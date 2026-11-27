import hashlib
import json
from uuid import UUID
from flask import request
from sqlalchemy import select, func
from . import rooms_bp
from .permissions import require_room, RoomAccessError, MODERATORS
from .library import body, clean, get_resource, room_folder
from .library_storage import collect_unused_files
from .moderation_services import record_action
from ..extensions import db
from ..models import Resource, ResourceFolder, ResourceBookmark, LibraryOperation


def sibling_name(room_id, parent_id, name, exclude=None):
    query = select(ResourceFolder.id).where(ResourceFolder.room_id == room_id,
        ResourceFolder.parent_id == parent_id, func.lower(ResourceFolder.name) == name.lower())
    if exclude: query = query.where(ResourceFolder.id != exclude)
    return db.session.scalar(query.with_for_update())


def copied_name(room_id, parent_id, name):
    if not sibling_name(room_id, parent_id, name): return name
    for number in range(1, 1001):
        suffix = '' if number == 1 else f' ({number})'
        candidate = 'Copy of ' + name[:100 - len(suffix) - 8] + suffix
        if not sibling_name(room_id, parent_id, candidate): return candidate
    raise RoomAccessError('Choose a different destination for this folder.', 409)


def copied_resource_title(room_id, folder_id, title):
    def exists(value):
        return db.session.scalar(select(Resource.id).where(Resource.room_id == room_id,
            Resource.folder_id == folder_id, func.lower(Resource.title) == value.lower()).with_for_update())
    if not exists(title): return title
    for number in range(1, 1001):
        suffix = '' if number == 1 else f' ({number})'
        candidate = 'Copy of ' + title[:150 - len(suffix) - 8] + suffix
        if not exists(candidate): return candidate
    raise RoomAccessError('Choose a different destination for this resource.', 409)


@rooms_bp.post('/<token>/library/operations')
def library_operation(token):
    room, member, role = require_room(token=token)
    data = body()
    try: request_id = str(UUID(data.get('requestId')))
    except (ValueError, TypeError, AttributeError): raise RoomAccessError('Send a valid operation identifier.') from None
    signature = hashlib.sha256(json.dumps({k: v for k, v in data.items() if k != 'requestId'}, sort_keys=True).encode()).hexdigest()
    previous = db.session.scalar(select(LibraryOperation).where(LibraryOperation.room_id == room.id,
        LibraryOperation.user_id == member.user_id, LibraryOperation.request_id == request_id).with_for_update())
    if previous:
        if previous.signature != signature: raise RoomAccessError('This operation identifier was already used.', 409)
        return previous.result
    action = data.get('action')
    items = data.get('items')
    if action not in ('copy', 'move', 'delete', 'rename') or not isinstance(items, list) or not 1 <= len(items) <= 100:
        raise RoomAccessError('Choose up to 100 library items and an action.')
    if action == 'rename' and len(items) != 1: raise RoomAccessError('Rename one item at a time.')
    selected_folders, selected_resources = {}, {}
    for item in items:
        if not isinstance(item, dict) or type(item.get('id')) is not int or not 0 < item['id'] <= 2147483647:
            raise RoomAccessError('Choose valid library items.')
        if item.get('kind') == 'folder':
            row = room_folder(room, item['id']); selected_folders[row.id] = row
        elif item.get('kind') == 'resource':
            row = get_resource(room, member, role, item['id']); selected_resources[row.id] = row
        else: raise RoomAccessError('Choose files, notes, links or folders from this library.')
    folders = {row.id: row for row in db.session.scalars(select(ResourceFolder).where(ResourceFolder.room_id == room.id))}
    children = {}
    for row in folders.values(): children.setdefault(row.parent_id, []).append(row.id)
    def descendants(roots):
        found, pending = set(), list(roots)
        while pending:
            ident = pending.pop()
            if ident in found: continue
            found.add(ident); pending.extend(children.get(ident, []))
            if len(found) > 1000: raise RoomAccessError('Handle fewer folders in one operation.')
        return found
    all_folders = descendants(selected_folders)
    root_folders = [row for row in selected_folders.values() if row.parent_id not in all_folders]
    nested_resources = list(db.session.scalars(select(Resource).where(Resource.room_id == room.id, Resource.folder_id.in_(all_folders)))) if all_folders else []
    resources = {row.id: row for row in [*selected_resources.values(), *nested_resources]}
    if len(resources) > 1000: raise RoomAccessError('Handle fewer than 1,000 resources at a time.')
    if action == 'rename':
        if role not in MODERATORS and (any(row.creator_id != member.user_id for row in selected_folders.values()) or any(row.author_id != member.user_id for row in selected_resources.values())):
            raise RoomAccessError('Only the owner or a room admin can rename this item.', 403)
    elif action != 'copy':
        if role not in MODERATORS and (any(folders[ident].creator_id != member.user_id for ident in all_folders) or
                any(row.author_id != member.user_id for row in resources.values())):
            raise RoomAccessError('Only the owner of every selected item, or a room admin, can change these items and their contents.', 403)
    else:
        resources = {ident: row for ident, row in resources.items() if row.status == 'published' or row.author_id == member.user_id or role in MODERATORS}
    destination_id = data.get('destinationId')
    if action in ('copy', 'move'):
        if destination_id is not None: room_folder(room, destination_id)
        if destination_id in all_folders: raise RoomAccessError('Choose a destination outside the selected folders.')
    result_items = []
    loose = [row for row in selected_resources.values() if row.folder_id not in all_folders]
    if action == 'rename':
        name = clean(data.get('name', ''), 100 if selected_folders else 150, True)
        row = next(iter(selected_folders.values() or selected_resources.values()))
        if selected_folders:
            if sibling_name(room.id, row.parent_id, name, row.id): raise RoomAccessError('A folder with this name already exists here.', 409)
            row.name = name
        else: row.title = name
    elif action == 'move':
        for row in root_folders:
            if sibling_name(room.id, destination_id, row.name, row.id): raise RoomAccessError('A folder with this name already exists at the destination. Rename it first.', 409)
            row.parent_id = destination_id
            db.session.flush()
        for row in loose: row.folder_id = destination_id
    elif action == 'copy':
        mapping = {}
        pending = [(row.id, destination_id, True) for row in root_folders]
        while pending:
            ident, parent, is_root = pending.pop(0)
            original = folders[ident]
            created = ResourceFolder(room_id=room.id, creator_id=member.user_id, parent_id=parent,
                name=copied_name(room.id, parent, original.name), description=original.description)
            db.session.add(created); db.session.flush(); mapping[ident] = created.id
            if is_root: result_items.append({'kind': 'folder', 'id': created.id})
            pending.extend((child, created.id, False) for child in children.get(ident, []))
        for original in resources.values():
            if original.folder_id not in mapping and original.id not in selected_resources: continue
            row = Resource(room_id=room.id, author_id=member.user_id,
                folder_id=mapping.get(original.folder_id, destination_id), title=original.title if original.folder_id in mapping else copied_resource_title(room.id, destination_id, original.title),
                description=original.description, kind=original.kind, content=original.content,
                tags=list(original.tags or []), version=original.version, source=original.source,
                file_id=original.file_id, file_name=original.file_name, mime_type=original.mime_type, size_bytes=original.size_bytes,
                status='pending' if original.status != 'published' or (room.require_upload_approval and role not in MODERATORS) else 'published')
            db.session.add(row); db.session.flush()
            if original.id in selected_resources and original.folder_id not in mapping: result_items.append({'kind': 'resource', 'id': row.id})
    else:
        resource_ids = list(resources)
        if resource_ids:
            db.session.execute(db.delete(ResourceBookmark).where(ResourceBookmark.resource_id.in_(resource_ids)))
            db.session.execute(db.delete(Resource).where(Resource.id.in_(resource_ids)))
        if all_folders: db.session.execute(db.delete(ResourceFolder).where(ResourceFolder.id.in_(all_folders)))
        db.session.flush(); collect_unused_files(room.id)
    if action != 'copy': result_items = items
    target = result_items[0]
    record_action(room.id, member.user_id, f'library.{action}', target['kind'], target['id'], f'{action.capitalize()} library selection.')
    result = {'ok': True, 'action': action, 'items': result_items}
    db.session.add(LibraryOperation(room_id=room.id, user_id=member.user_id, request_id=request_id, signature=signature, result=result))
    db.session.commit()
    from ..messaging.events import room_changed
    room_changed(room.id)
    return result
