import json
import re
from codecs import BOM_UTF8, BOM_UTF16_BE, BOM_UTF16_LE
from io import BytesIO
from urllib.parse import urlsplit
from flask import current_app, request, send_file
from sqlalchemy import select, or_, func, cast, String
from sqlalchemy.exc import IntegrityError
from werkzeug.utils import secure_filename
from . import rooms_bp
from .code_changes import code_line_changes
from .permissions import require_room, require_admin, MODERATORS, RoomAccessError
from .permission_policy import is_suspended, room_permission
from .moderation_services import record_action, reason_text, storage_used
from .work_sources import validate_source, resolve_source, resolve_sources
from ..extensions import db, socketio
from ..file_cache import open_upload
from ..contributions import credit
from ..models import Resource, ResourceFolder, ResourceChunk, ResourceBookmark, ResourceFile, User
from ..models.library import library_name_key
from ..models.messaging import utc_now
from ..messaging.file_rules import FILE_TYPES
from ..notifications.room_alerts import enqueue, invalidate
from ..upload_storage import store_chunks
from ..upload_validation import (CODE_FILE_EXTENSIONS, MAX_FILE_BYTES, UPLOAD_SIZE_ERROR,
                                 UploadTooLarge, decode_upload_text, validate_upload)

RESOURCE_FILE_TYPES = {**FILE_TYPES, **dict.fromkeys(CODE_FILE_EXTENSIONS, "text/plain")}
CODE_PREVIEW_BYTES = 64 * 1024

def clean(value, limit, required=False):
    if not isinstance(value,str) or len(value.strip()) > limit or (required and not value.strip()):
        raise RoomAccessError(f'Enter text of up to {limit} characters.')
    return value.strip()

def body():
    if request.mimetype == 'multipart/form-data':
        try: value = json.loads(request.form.get('metadata','{}'))
        except (ValueError,TypeError): raise RoomAccessError('Invalid metadata.') from None
    else: value = request.get_json(silent=True)
    if not isinstance(value,dict): raise RoomAccessError('Send resource metadata.')
    return value

def get_resource(room, member, role, rid, *, lock=False):
    row = db.session.get(Resource, rid, with_for_update=lock, populate_existing=lock)
    if not row or row.room_id != room.id or (row.status != 'published' and row.author_id != member.user_id and role not in MODERATORS):
        raise RoomAccessError('Resource not found.',404)
    return row

def is_library_pdf(row):
    return (row.kind == 'file' and row.mime_type == FILE_TYPES['pdf']
            and (row.file_name or '').lower().endswith('.pdf'))

def library_code_extension(row):
    extension = (row.file_name or '').rpartition('.')[2].lower()
    if row.kind == 'file' and row.mime_type == 'text/plain' and extension in CODE_FILE_EXTENSIONS:
        return extension
    return None


def serialize(row,room,member,role,*,authors=None,bookmarks=None,sources=None):
    if authors is not None:
        author_name=authors.get(row.author_id,'Deleted account')
    else:
        user=db.session.get(User,row.author_id) if row.author_id else None
        author_name=user.name if user else 'Deleted account'
    source_key=(row.source.get('kind'),row.source.get('id')) if row.source else None
    linked = resolve_source(room, row.source) if sources is None else sources.get(source_key)
    download_url = f'/api/room/{room.token}/resources/{row.id}/file' if row.file_name and row.file_id and row.status != 'rejected' else None
    return {'id':row.id,'title':row.title,'description':row.description,'kind':row.kind,
            'content':row.content,'folderId':row.folder_id,'tags':row.tags,'version':row.version,
            'pinned':row.pinned,'status':row.status,'reason':row.reason,'author':author_name,
            'authorId':row.author_id,'createdAt':row.created_at.isoformat()+'Z',
            'source':linked,'fileName':row.file_name,'size':row.size_bytes,
            'downloadUrl':download_url,
            'previewUrl':f'{download_url}?preview=1' if download_url and is_library_pdf(row) else None,
            'codePreviewUrl':f'{download_url}?preview=code' if download_url and library_code_extension(row) else None,
            'bookmarked':row.id in bookmarks if bookmarks is not None else db.session.get(ResourceBookmark,(row.id,member.user_id)) is not None,
            'canEdit':not room.archived_at and (row.author_id==member.user_id or role in MODERATORS)}

def metadata(room,row,data,role):
    row.title=clean(data.get('title',row.title or ''),150,True)
    row.description=clean(data.get('description',row.description or ''),3000)
    row.version=clean(data.get('version',row.version or '1'),40,True)
    tags=data.get('tags',row.tags or [])
    if not isinstance(tags,list) or len(tags)>12: raise RoomAccessError('Use up to 12 tags.')
    row.tags=list(dict.fromkeys(clean(tag,40,True) for tag in tags))
    if 'folderId' in data:
        fid=data['folderId']
        folder=db.session.get(ResourceFolder,fid) if type(fid) is int else None
        if fid is not None and (not folder or folder.room_id!=room.id): raise RoomAccessError('Choose a room folder.')
        row.folder_id=fid
    if 'source' in data: row.source=validate_source(room,data['source'])
    if 'pinned' in data:
        if type(data['pinned']) is not bool: raise RoomAccessError('Invalid pin setting.')
        require_admin(role)
        row.pinned=data['pinned']
    if row.kind in ('note','link'):
        row.content=clean(data.get('content',row.content or ''),12000 if row.kind=='note' else 2000,True)
        if row.kind=='link':
            try:
                url=urlsplit(row.content)
                if url.scheme not in ('https','http') or not url.hostname or url.username or url.password: raise ValueError()
            except ValueError: raise RoomAccessError('Use a valid HTTP or HTTPS link.') from None

def visible_resources(room, member, role):
    query = select(Resource).where(Resource.room_id == room.id)
    if role not in MODERATORS:
        query = query.where(or_(Resource.status == 'published', Resource.author_id == member.user_id))
    return query


def room_folder(room, value):
    if type(value) is not int or not 0 < value <= 2147483647:
        raise RoomAccessError('Choose a room folder.')
    folder = db.session.get(ResourceFolder, value)
    if not folder or folder.room_id != room.id:
        raise RoomAccessError('Folder not found.', 404)
    return folder


@rooms_bp.get('/<token>/resources')
def resources(token):
    room, member, role = require_room(token=token)
    accessible = visible_resources(room, member, role)
    query = accessible
    folder_id = request.args.get('folder')
    if folder_id == 'root':
        query = query.where(Resource.folder_id.is_(None))
    elif folder_id is not None:
        try:
            ident = int(folder_id)
        except ValueError:
            raise RoomAccessError('Choose a room folder.') from None
        folder = room_folder(room, ident)
        query = query.where(Resource.folder_id == folder.id)
    term = clean(request.args.get('q', ''), 200)
    if term:
        fields = (Resource.title, Resource.description, Resource.content, Resource.file_name, cast(Resource.tags, String))
        query = query.where(or_(*(field.icontains(term, autoescape=True) for field in fields)))
    kind = request.args.get('kind', 'all')
    if kind not in ('all', 'file', 'link', 'note'):
        raise RoomAccessError('Choose files, links or notes.')
    if kind != 'all':
        query = query.where(Resource.kind == kind)
    status = request.args.get('status', 'all')
    if status == 'saved':
        query = query.where(select(ResourceBookmark.resource_id).where(
            ResourceBookmark.resource_id == Resource.id, ResourceBookmark.user_id == member.user_id).exists())
    elif status in ('published', 'pending', 'rejected'):
        query = query.where(Resource.status == status)
    elif status != 'all':
        raise RoomAccessError('Choose a resource status.')
    order = request.args.get('sort', 'name')
    if order not in ('newest', 'oldest', 'name'):
        raise RoomAccessError('Choose a sort order.')
    try:
        offset = int(request.args.get('offset', 0))
        if not 0 <= offset <= 100000:
            raise ValueError()
    except ValueError:
        raise RoomAccessError('Invalid page.') from None
    ordering = (Resource.title_key.asc(), Resource.id.asc()) if order == 'name' else (
        Resource.id.asc() if order == 'oldest' else Resource.id.desc(),)
    rows = db.session.scalars(query.order_by(Resource.pinned.desc(), *ordering).offset(offset).limit(51)).all()
    has_more = len(rows) > 50
    # The final page already gives the exact total unless its offset is past the end.
    if has_more or (offset and not rows):
        total = db.session.scalar(query.with_only_columns(func.count()))
    else:
        total = offset + len(rows)
    folders = db.session.scalars(select(ResourceFolder).where(ResourceFolder.room_id == room.id)).all()
    folders.sort(key=lambda folder: (library_name_key(folder.name), folder.id))
    counts = dict(db.session.execute(accessible.with_only_columns(Resource.folder_id, func.count()).group_by(Resource.folder_id)).all())
    page=rows[:50]
    authors=dict(db.session.execute(select(User.id,User.name).where(User.id.in_({r.author_id for r in page if r.author_id}))).all()) if page else {}
    bookmarks=set(db.session.scalars(select(ResourceBookmark.resource_id).where(ResourceBookmark.user_id==member.user_id,ResourceBookmark.resource_id.in_([r.id for r in page])))) if page else set()
    sources = resolve_sources(room, (row.source for row in page))
    return {'resources': [serialize(r, room, member, role, authors=authors, bookmarks=bookmarks, sources=sources) for r in page],
            'folders': [{'id': r.id, 'name': r.name, 'description': r.description, 'parentId': r.parent_id,
                         'resourceCount': counts.get(r.id, 0), 'canManage': not room.archived_at and (role in MODERATORS or r.creator_id == member.user_id)} for r in folders],
            'total': total, 'nextOffset': offset + 50 if has_more else None, 'admin': role in MODERATORS}

@rooms_bp.get('/<token>/resources/<int:rid>')
def resource_detail(token,rid):
    room,member,role=require_room(token=token)
    return serialize(get_resource(room,member,role,rid),room,member,role)

@rooms_bp.post('/<token>/resource-folders')
def create_folder(token):
    # require_room locks the room for writes. This also serializes duplicate-name
    # checks for root folders, whose nullable parent is not covered by MySQL UNIQUE.
    room, member, role = require_room(token=token)
    data = body()
    parent_id = data.get('parentId')
    if parent_id is not None:
        room_folder(room, parent_id)
    name = clean(data.get('name', ''), 100, True)
    exists = db.session.scalar(select(ResourceFolder.id).where(
        ResourceFolder.room_id == room.id, ResourceFolder.parent_id == parent_id,
        func.lower(ResourceFolder.name) == name.lower()).with_for_update())
    if exists:
        raise RoomAccessError('A folder with this name already exists in this location.', 409)
    row = ResourceFolder(room_id=room.id, creator_id=member.user_id, parent_id=parent_id, name=name,
                         description=clean(data.get('description', ''), 1000))
    db.session.add(row)
    try:
        db.session.flush()
        record_action(room.id, member.user_id, 'resource.folder-create', 'resource-folder', row.id, 'Folder created.')
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        raise RoomAccessError('A folder with this name already exists in this location.', 409) from None
    return {'id': row.id, 'name': row.name, 'description': row.description,
            'parentId': row.parent_id, 'resourceCount': 0}, 201

@rooms_bp.post('/<token>/resources')
def create_resource(token):
    room,member,role=require_room(token=token)
    data=body()
    kind=data.get('kind')
    if kind not in ('note','link','file'): raise RoomAccessError('Choose a note, link or file.')
    row=Resource(room_id=room.id,author_id=member.user_id,kind=kind,content='',title='',description='',version='1',tags=[],
                 status='pending' if room.require_upload_approval and role not in MODERATORS else 'published')
    metadata(room,row,data,role)
    if kind=='file':
        if not room_permission(room, role, 'upload_files', member=member): raise RoomAccessError('File sharing is disabled.',403)
        upload=request.files.get('file')
        if not upload or not upload.filename: raise RoomAccessError('Choose a file.')
        stem,dot,ext=upload.filename.rpartition('.')
        ext=ext.lower()
        if not dot or ext not in RESOURCE_FILE_TYPES: raise RoomAccessError('This file type is not allowed.')
        row.file_name=(secure_filename(stem)[:240] or 'file')+'.'+ext
        row.mime_type=RESOURCE_FILE_TYPES[ext]
        try:
            size = validate_upload(upload.stream, ext)
        except ValueError as error:
            raise RoomAccessError(str(error), 413 if isinstance(error, UploadTooLarge) else 400) from error
        if room.upload_limit_bytes is not None and size > room.upload_limit_bytes - storage_used(room.id):
            raise RoomAccessError('File exceeds the room limit.', 413)
        stored = ResourceFile(room_id=room.id, size_bytes=size)
        db.session.add(stored)
        db.session.flush()
        store_chunks(upload.stream, ResourceChunk, file_id=stored.id)
        row.file_id = stored.id
        row.size_bytes = size
    db.session.add(row)
    db.session.flush()
    record_action(room.id,member.user_id,'resource.upload','resource',row.id,'Resource created.')
    if row.status=='published': credit(room.id,row.author_id,'resource',row.id,row.title)
    db.session.commit()
    return serialize(row,room,member,role),201

@rooms_bp.patch('/<token>/resources/<int:rid>')
def edit_resource(token,rid):
    room,member,role=require_room(token=token)
    row=get_resource(room,member,role,rid)
    if row.author_id!=member.user_id and role not in MODERATORS: raise RoomAccessError('Cannot edit this resource.',403)
    data=body()
    metadata(room,row,data,role)
    if room.require_upload_approval and role not in MODERATORS:
        row.status='pending'
        row.reason=None
    record_action(room.id,member.user_id,'resource.edit','resource',rid,'Resource updated.')
    db.session.commit()
    return serialize(row,room,member,role)

@rooms_bp.patch('/<token>/resources/<int:rid>/review')
def review_resource(token,rid):
    room,member,role=require_room(token=token)
    require_admin(role)
    row=get_resource(room,member,role,rid)
    data=body()
    decision=data.get('decision')
    if row.status!='pending' or decision not in ('approve','reject'): raise RoomAccessError('Choose a pending submission and decision.',409)
    row.reason=reason_text(data if data.get('reason') else {**data,'reason':'Approved for the room.'} if decision=='approve' else data)
    row.status='published' if decision=='approve' else 'rejected'
    record_action(room.id,member.user_id,'resource.'+decision,'resource',rid,row.reason)
    if decision=='approve': credit(room.id,row.author_id,'resource',rid,row.title)
    users=set()
    if row.author_id and enqueue(room.id,row.author_id,f'resource-review:{rid}:{row.updated_at.isoformat()}','approval','resource',f'Resource {row.status}',{'kind':'resource','id':rid}):
        users.add(row.author_id)
    db.session.commit()
    invalidate(users)
    return serialize(row,room,member,role)

@rooms_bp.put('/<token>/resources/<int:rid>/bookmark')
def bookmark(token,rid):
    room,member,role=require_room(token=token,allow_archived=True)
    row=get_resource(room,member,role,rid)
    if row.status!='published': raise RoomAccessError('Only published resources can be bookmarked.')
    value=body().get('bookmarked')
    if type(value) is not bool: raise RoomAccessError('Choose bookmark state.')
    saved=db.session.get(ResourceBookmark,(rid,member.user_id))
    if value and not saved: db.session.add(ResourceBookmark(resource_id=rid,user_id=member.user_id))
    elif saved and not value: db.session.delete(saved)
    db.session.commit()
    return {'bookmarked':value}

@rooms_bp.delete('/<token>/resources/<int:rid>')
def delete_resource(token,rid):
    room,member,role=require_room(token=token)
    row=get_resource(room,member,role,rid)
    if row.author_id!=member.user_id and role not in MODERATORS: raise RoomAccessError('Cannot remove this resource.',403)
    reason=reason_text(body(),'Removed by author.')
    record_action(room.id,member.user_id,'resource.remove','resource',rid,reason)
    db.session.execute(db.delete(ResourceBookmark).where(ResourceBookmark.resource_id==rid))
    db.session.delete(row)
    db.session.flush()
    from .library_storage import collect_unused_files
    collect_unused_files(room.id)
    db.session.commit()
    return {'ok':True}


def resource_key(row):
    # Editing code creates a new ResourceFile. Include the resource creation
    # timestamp because SQLite can reuse numeric IDs after a deletion.
    return ('library', row.room_id, row.id, row.created_at, row.file_id, row.size_bytes)


def open_resource(row):
    query = select(ResourceChunk.data).where(ResourceChunk.file_id == row.file_id).order_by(ResourceChunk.number)
    return open_upload(resource_key(row), row.size_bytes, query, RoomAccessError('File is incomplete.', 503))


def read_code_bytes(row, limit):
    def load_prefix(stream):
        # Bound SQL output too. Closing a streaming cursor may drain the entire
        # result. Older files may use smaller chunks than the preview limit.
        number = -1
        while stream.tell() < limit:
            part = db.session.execute(select(ResourceChunk.number,
                func.substr(ResourceChunk.data, 1, limit - stream.tell())).where(
                    ResourceChunk.file_id == row.file_id, ResourceChunk.number > number
                ).order_by(ResourceChunk.number).limit(1)).first()
            if part is None:
                raise RoomAccessError('File is incomplete.', 503)
            number, chunk = part
            stream.write(chunk)

    if limit == row.size_bytes:
        reader = open_resource(row)
    else:
        key = resource_key(row)
        reader = current_app.extensions['upload_cache'].open(
            ('preview', key, limit), limit, load_prefix, full_key=key)
    try:
        return reader.read(limit)
    finally:
        reader.close()


def code_preview(row, can_edit, *, full=False, saved_bytes=None):
    extension = library_code_extension(row)
    if not extension:
        raise RoomAccessError('Code preview not available.', 404)
    if full and not can_edit:
        raise RoomAccessError('Only room admins can edit code files.', 403)

    limit = row.size_bytes if full else min(row.size_bytes, CODE_PREVIEW_BYTES)
    truncated = row.size_bytes > limit
    try:
        data = read_code_bytes(row, limit) if saved_bytes is None else saved_bytes[:limit]
        source = decode_upload_text(data, final=not truncated)
    except UnicodeError as error:
        raise RoomAccessError('The file could not be read as text.', 422) from error

    stored = db.session.get(ResourceFile, row.file_id)
    editor = db.session.get(User, stored.edited_by_id) if stored and stored.edited_by_id else None
    return {
        'source': source, 'extension': extension, 'truncated': truncated,
        'canEdit': can_edit, 'revision': row.file_id if can_edit else None,
        'editedBy': (editor.name if editor else 'Deleted account') if stored and stored.edited_at else None,
        'editedAt': stored.edited_at.isoformat() + 'Z' if stored and stored.edited_at else None,
        'changes': (stored.code_changes or []) if stored else [],
    }, 200, {'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff'}


def encode_code_edit(text, original):
    original_text = decode_upload_text(original)
    newline = re.search(r'\r\n|\r|\n', original_text)
    text = text.replace('\r\n', '\n').replace('\r', '\n')
    if newline and newline[0] != '\n':
        text = text.replace('\n', newline[0])
    for bom, encoding in ((BOM_UTF8, 'utf-8'), (BOM_UTF16_LE, 'utf-16-le'), (BOM_UTF16_BE, 'utf-16-be')):
        if original.startswith(bom):
            return bom + text.encode(encoding)
    encoding = 'utf-8' if original_text.encode('utf-8') == original else 'cp1252'
    return text.encode(encoding)


@rooms_bp.post('/<token>/resources/<int:rid>/file/code')
def save_code(token, rid):
    room, member, role = require_room(token=token)
    if role not in MODERATORS:
        raise RoomAccessError('Only room admins can edit code files.', 403)
    row = get_resource(room, member, role, rid, lock=True)
    extension = library_code_extension(row)
    if not extension or not row.file_id or row.status == 'rejected':
        raise RoomAccessError('Code preview not available.', 404)

    revision = body().get('revision')
    if type(revision) is not int or revision != row.file_id:
        raise RoomAccessError('This file changed while you were editing it. Reopen the preview to get the latest code.', 409)
    upload = request.files.get('file')
    if upload is None:
        raise RoomAccessError('Send the updated code.')

    original = read_code_bytes(row, row.size_bytes)
    try:
        text = upload.stream.read(MAX_FILE_BYTES + 1)
        if len(text) > MAX_FILE_BYTES:
            raise UploadTooLarge(UPLOAD_SIZE_ERROR)
        data = encode_code_edit(text.decode('utf-8'), original)
        validate_upload(BytesIO(data), extension)
    except UnicodeError as error:
        raise RoomAccessError('The changes could not be saved in the original file encoding.', 422) from error
    except ValueError as error:
        raise RoomAccessError(str(error), 413 if isinstance(error, UploadTooLarge) else 400) from error
    if data == original:
        return code_preview(row, True, saved_bytes=original)

    if room.upload_limit_bytes is not None:
        used = storage_used(room.id)
        shared = db.session.scalar(select(Resource.id).where(Resource.file_id == row.file_id, Resource.id != row.id)
                                   .limit(1).with_for_update())
        replaced = 0 if shared is not None else row.size_bytes
        if used - replaced + len(data) > room.upload_limit_bytes:
            raise RoomAccessError('File exceeds the room limit.', 413)

    stored = ResourceFile(
        room_id=room.id, size_bytes=len(data), edited_by_id=member.user_id, edited_at=utc_now(),
        code_changes=code_line_changes(decode_upload_text(original), decode_upload_text(data)),
    )
    db.session.add(stored)
    db.session.flush()
    store_chunks(BytesIO(data), ResourceChunk, file_id=stored.id)
    row.file_id = stored.id
    row.size_bytes = len(data)
    db.session.flush()
    from .library_storage import collect_unused_files
    collect_unused_files(room.id)
    result = code_preview(row, True, saved_bytes=data)
    db.session.commit()
    socketio.emit('room:changed', {'area': 'library'}, to=f'workspace:{room.id}')
    return result


@rooms_bp.get('/<token>/resources/<int:rid>/file')
def resource_file(token,rid):
    room,member,role=require_room(token=token)
    row=get_resource(room,member,role,rid)
    if not row.file_name or not row.file_id or row.status=='rejected': raise RoomAccessError('File not available.',404)
    preview_mode = request.args.get('preview')
    if preview_mode == 'code':
        can_edit = role in MODERATORS and room.archived_at is None and not is_suspended(room, member, role)
        return code_preview(row, can_edit, full=request.args.get('edit') == '1')
    preview = preview_mode == '1'
    if preview and not is_library_pdf(row):
        raise RoomAccessError('PDF preview not available.', 404)
    data = open_resource(row)
    response = send_file(data, as_attachment=not preview, download_name=row.file_name,
                         mimetype=row.mime_type, conditional=False)
    response.content_length = row.size_bytes
    response.headers['Cache-Control'] = 'private, no-store'
    response.headers['X-Content-Type-Options'] = 'nosniff'
    response.call_on_close(data.close)
    return response
