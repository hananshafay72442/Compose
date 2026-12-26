from copy import deepcopy
from datetime import timedelta
from uuid import uuid4
from flask import request,current_app,send_file
from sqlalchemy import select, func
from sqlalchemy.orm import load_only
from . import rooms_bp
from .permissions import require_room, MODERATORS, RoomAccessError
from .moderation_services import record_action
from ..extensions import db, socketio
from ..models import RoomDocument, DocumentCheckpoint, DocumentComment, DocumentPresence, RoomMember, User
from ..models.messaging import utc_now
from ..contributions import credit

KINDS=('paragraph','heading','list','table','link')
TEMPLATES={'blank':[('paragraph','')],'proposal':[('heading','Problem statement'),('paragraph',''),('heading','Objectives'),('list',''),('heading','Scope'),('paragraph','')],
           'minutes':[('heading','Agenda'),('list',''),('heading','Decisions'),('paragraph',''),('heading','Action items'),('table','Task | Owner | Due date')],
           'study':[('heading','Key concepts'),('paragraph',''),('heading','Questions'),('list','')],
           'report':[('heading','Introduction'),('paragraph',''),('heading','Findings'),('paragraph',''),('heading','Conclusion'),('paragraph','')]}

def text(value,maximum,required=False):
    if not isinstance(value,str) or len(value)>maximum or (required and not value.strip()):
        raise RoomAccessError(f'Enter text of up to {maximum} characters.')
    return value

def body():
    value=request.get_json(silent=True)
    if not isinstance(value,dict): raise RoomAccessError('Send document data.')
    return value

def block(kind,content,rev):
    return {'id':str(uuid4()),'kind':kind,'text':content,'version':rev}

def find(room,did):
    doc=db.session.get(RoomDocument,did)
    if not doc or doc.room_id!=room.id: raise RoomAccessError('Document not found.',404)
    return doc

def check_document(room, did):
    # Presence, ticket and checkpoint requests only need to verify room ownership.
    if db.session.scalar(select(RoomDocument.id).where(
            RoomDocument.id == did, RoomDocument.room_id == room.id)) is None:
        raise RoomAccessError('Document not found.', 404)


def check_revision(value,expected):
    if type(value) is not int or value!=expected:
        raise RoomAccessError('Someone changed this content. Review the latest version before saving.',409)

def info(doc):
    return {'id':doc.id,'title':doc.title,'topic':doc.topic,'revision':doc.revision,'authorId':doc.author_id,'updatedAt':doc.updated_at.isoformat()+'Z'}

def details(doc,room):
    since=utc_now()-timedelta(seconds=45)
    active=db.session.execute(select(User.id, User.name).select_from(DocumentPresence).join(User,User.id==DocumentPresence.user_id)
        .join(RoomMember,(RoomMember.room_id==room.id)&(RoomMember.user_id==User.id))
        .where(DocumentPresence.document_id==doc.id,DocumentPresence.seen_at>=since)).all()
    comments=db.session.execute(select(DocumentComment,User.name).outerjoin(User,User.id==DocumentComment.author_id)
        .where(DocumentComment.document_id==doc.id).order_by(DocumentComment.id).limit(1000)).all()
    checkpoints=db.session.execute(select(DocumentCheckpoint.id, DocumentCheckpoint.name, DocumentCheckpoint.created_at).where(DocumentCheckpoint.document_id==doc.id).order_by(DocumentCheckpoint.id.desc()).limit(100)).all()
    return {**info(doc),'blocks':doc.blocks,'people':[{'id':u.id,'name':u.name} for u in active],
            'comments':[{'id':c.id,'authorId':c.author_id,'author':name or 'Deleted account','parentId':c.parent_id,'blockId':c.block_id,'quote':c.quote,'body':c.body,'resolved':c.resolved,'createdAt':c.created_at.isoformat()+'Z'} for c,name in comments],
            'checkpoints':[{'id':c.id,'name':c.name,'createdAt':c.created_at.isoformat()+'Z'} for c in checkpoints]}

def notify(room):
    socketio.emit('room:changed',{'area':'documents'},to=f'workspace:{room.id}')

def saved(doc,room,member,qualifies=True):
    doc.search_text='\n'.join(b['text'] for b in doc.blocks)
    if len(doc.search_text.encode('utf-8'))>60000 or len(doc.blocks)>200:
        raise RoomAccessError('Document limit reached. Split the content into another document.')
    doc.updated_at=utc_now()
    if qualifies:
        if credit(room.id,member.user_id,'document',doc.id,doc.title,daily=True):
            record_action(room.id,member.user_id,'document.edit','document',doc.id,'Document editing session saved.')
    db.session.commit()
    notify(room)
    return details(doc,room)

@rooms_bp.get('/<token>/documents')
def documents(token):
    room,_,_=require_room(token=token)
    rows=db.session.scalars(select(RoomDocument).options(load_only(RoomDocument.id,RoomDocument.title,RoomDocument.topic,RoomDocument.revision,RoomDocument.author_id,RoomDocument.updated_at)).where(RoomDocument.room_id==room.id).order_by(RoomDocument.updated_at.desc()).limit(200))
    return {'documents':[info(row) for row in rows]}

@rooms_bp.post('/<token>/documents')
def create_document(token):
    room,member,_=require_room(token=token)
    data=body()
    template=data.get('template','blank')
    if not isinstance(template,str) or template not in TEMPLATES: raise RoomAccessError('Choose a document template.')
    row=RoomDocument(room_id=room.id,author_id=member.user_id,title=text(data.get('title'),150,True),topic=text(data.get('topic',''),100),
                     blocks=[block(k,t,1) for k,t in TEMPLATES[template]],revision=1)
    db.session.add(row)
    db.session.flush()
    return saved(row,room,member,False),201

@rooms_bp.post('/<token>/documents/<int:did>/collaboration-ticket')
def collaboration_ticket(token,did):
    room,member,_=require_room(token=token,allow_archived=True)
    check_document(room, did)
    if not current_app.config.get('COLLAB_INTERNAL_SECRET'): raise RoomAccessError('Collaboration server is not configured.',503)
    from ..collaboration_api import serializer
    user=db.session.get(User,member.user_id)
    name=f'doc-{did}'
    ticket=serializer().dumps({'document':name,'uid':user.id,'version':user.session_version})
    return {'name':name,'token':ticket,'readOnly':bool(room.archived_at),'user':{'id':user.id,'name':user.name}}

@rooms_bp.get('/<token>/documents/<int:did>')
def document(token,did):
    room,_,_=require_room(token=token)
    return details(find(room,did),room)

@rooms_bp.post('/<token>/documents/<int:did>/presence')
def presence(token,did):
    room,member,_=require_room(token=token,allow_archived=True)
    check_document(room, did)
    row=db.session.get(DocumentPresence,(did,member.user_id))
    if row: row.seen_at=utc_now()
    else: db.session.add(DocumentPresence(document_id=did,user_id=member.user_id))
    db.session.commit()
    return {'ok':True}

@rooms_bp.patch('/<token>/documents/<int:did>')
def edit_document(token,did):
    room,member,_=require_room(token=token)
    row=find(room,did)
    data=body()
    action=data.get('action')
    if action!='metadata' and (row.y_state is not None or current_app.config.get('COLLAB_INTERNAL_SECRET')): raise RoomAccessError('Use the live collaborative editor.',409)
    blocks=deepcopy(row.blocks)
    idx=next((i for i,b in enumerate(blocks) if b['id']==data.get('blockId')),None)
    revision=row.revision+1
    if action=='metadata':
        check_revision(data.get('revision'),row.revision)
        title=text(data.get('title'),150,True)
        topic=text(data.get('topic',''),100)
        if title==row.title and topic==row.topic: return details(row,room)
        row.title,row.topic=title,topic
    elif action=='add':
        kind=data.get('kind','paragraph')
        if kind not in KINDS: raise RoomAccessError('Choose a block type.')
        if data.get('blockId') and idx is None: raise RoomAccessError('Block was removed.',409)
        # Client operation id makes a retried add idempotent.
        from uuid import UUID
        try: bid=str(UUID(data.get('newId','')))
        except (ValueError,TypeError,AttributeError): raise RoomAccessError('Invalid block identifier.') from None
        if any(b['id']==bid for b in blocks): return details(row,room)
        new={'id':bid,'kind':kind,'text':text(data.get('text',''),12000),'version':revision}
        blocks.insert(idx+1 if idx is not None else len(blocks),new)
    elif action in ('edit','remove'):
        if idx is None: raise RoomAccessError('Block no longer exists.',409)
        current=blocks[idx]
        check_revision(data.get('version'),current['version'])
        if action=='remove':
            blocks.pop(idx)
            if not blocks: blocks=[block('paragraph','',revision)]
        else:
            kind=data.get('kind',current['kind'])
            if kind not in KINDS: raise RoomAccessError('Invalid block type.')
            value=text(data.get('text'),12000)
            if value==current['text'] and kind==current['kind']: return details(row,room)
            blocks[idx]={**current,'text':value,'kind':kind,'version':revision}
            if value != current['text']: blocks[idx].pop('runs',None)
    else: raise RoomAccessError('Choose a document operation.')
    row.blocks,row.revision=blocks,revision
    return saved(row,room,member,action!='add' or bool(data.get('text','').strip()))

def checkpoint(doc,member,name):
    if db.session.scalar(select(func.count()).select_from(DocumentCheckpoint).where(DocumentCheckpoint.document_id==doc.id))>=100:
        raise RoomAccessError('Checkpoint limit reached (100).')
    row=DocumentCheckpoint(document_id=doc.id,author_id=member.user_id,name=name,title=doc.title,topic=doc.topic,blocks=deepcopy(doc.blocks))
    db.session.add(row)
    return row

@rooms_bp.post('/<token>/documents/<int:did>/checkpoints')
def create_checkpoint(token,did):
    room,member,_=require_room(token=token)
    doc=find(room,did)
    data=body()
    check_revision(data.get('revision'),doc.revision)
    checkpoint(doc,member,text(data.get('name'),100,True))
    db.session.commit()
    notify(room)
    return details(doc,room)

@rooms_bp.post('/<token>/documents/<int:did>/checkpoints/<int:cid>/restore')
def restore_checkpoint(token,did,cid):
    room,member,role=require_room(token=token)
    doc=find(room,did)
    if doc.author_id!=member.user_id and role not in MODERATORS: raise RoomAccessError('Only the document author or room admin may restore.',403)
    check_revision(body().get('revision'),doc.revision)
    version=db.session.get(DocumentCheckpoint,cid)
    if not version or version.document_id!=did: raise RoomAccessError('Checkpoint not found.',404)
    checkpoint(doc,member,'Before restoring '+version.name[:80])
    if doc.y_state is not None or current_app.config.get('COLLAB_INTERNAL_SECRET'):
        doc.title,doc.topic=version.title,version.topic
        doc.revision+=1
        db.session.commit()
        return {**details(doc,room),'restoreBlocks':version.blocks}
    doc.revision+=1
    doc.title,doc.topic=version.title,version.topic
    doc.blocks=[{**b,'version':doc.revision} for b in version.blocks]
    return saved(doc,room,member,False)

@rooms_bp.post('/<token>/documents/<int:did>/comments')
def comment(token,did):
    room,member,_=require_room(token=token)
    doc=find(room,did)
    data=body()
    parent=None
    if data.get('parentId') is not None:
        parent=db.session.get(DocumentComment,data['parentId']) if type(data['parentId']) is int else None
        if not parent or parent.document_id!=did or parent.parent_id or parent.resolved: raise RoomAccessError('Choose an open comment thread.')
    bid=parent.block_id if parent else data.get('blockId')
    quote='' if parent else text(data.get('quote',''),500)
    if not parent:
        current=next((b for b in doc.blocks if b['id']==bid),None)
        if current is None or (quote and quote not in current['text']): raise RoomAccessError('The selected passage changed. Select it again.',409)
    if db.session.scalar(select(func.count()).select_from(DocumentComment).where(DocumentComment.document_id==did))>=1000:
        raise RoomAccessError('Comment limit reached (1000).')
    db.session.add(DocumentComment(document_id=did,author_id=member.user_id,parent_id=parent.id if parent else None,block_id=bid,quote=quote,body=text(data.get('body'),3000,True)))
    db.session.commit()
    notify(room)
    return details(doc,room)

@rooms_bp.patch('/<token>/documents/<int:did>/comments/<int:cid>')
def resolve_comment(token,did,cid):
    room,member,role=require_room(token=token)
    doc=find(room,did)
    row=db.session.get(DocumentComment,cid)
    if not row or row.document_id!=did or row.parent_id: raise RoomAccessError('Thread not found.',404)
    if member.user_id not in (row.author_id,doc.author_id) and role not in MODERATORS: raise RoomAccessError('Cannot resolve this thread.',403)
    value=body().get('resolved')
    if type(value) is not bool: raise RoomAccessError('Choose a resolution state.')
    row.resolved=value
    db.session.commit()
    notify(room)
    return details(doc,room)


@rooms_bp.get('/<token>/documents/<int:did>/export.docx')
def export_document(token, did):
    room, _, _ = require_room(token=token, allow_archived=True)
    doc = find(room, did)
    from .document_export import word_document, xml_text
    author = db.session.get(User, doc.author_id) if doc.author_id else None
    filename = ''.join(c for c in xml_text(doc.title) if ord(c) >= 32 and ord(c) != 127 and c not in '/\\:*?"<>|').strip('. ')[:140] or 'Document'
    response = send_file(word_document(doc, author.name if author else 'Compose'),
                         mimetype='application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                         as_attachment=True, download_name=filename + '.docx', max_age=0)
    response.headers['Cache-Control'] = 'private, no-store'
    return response


@rooms_bp.get('/<token>/documents/<int:did>/checkpoints/<int:cid>')
def preview_checkpoint(token, did, cid):
    room, _, _ = require_room(token=token, allow_archived=True)
    check_document(room, did)
    row = db.session.get(DocumentCheckpoint, cid)
    if not row or row.document_id != did:
        raise RoomAccessError('Checkpoint not found.', 404)
    return {'id': row.id, 'name': row.name, 'title': row.title, 'topic': row.topic,
            'blocks': row.blocks, 'createdAt': row.created_at.isoformat() + 'Z'}


@rooms_bp.post('/<token>/documents/<int:did>/library')
def share_document(token, did):
    from sqlalchemy import or_
    from ..models import Resource, ResourceFolder
    from .library import serialize
    from .work_sources import source_data
    from urllib.parse import urljoin
    room, member, role = require_room(token=token)
    doc = find(room, did)
    data = body()
    folder_id = data.get('folderId')
    if folder_id is not None:
        folder = db.session.get(ResourceFolder, folder_id) if type(folder_id) is int else None
        if not folder or folder.room_id != room.id:
            raise RoomAccessError('Choose a folder in this room.')
    query = select(Resource).where(Resource.room_id == room.id, Resource.folder_id == folder_id,
        Resource.kind == 'link', Resource.status.in_(('published', 'pending')), Resource.source['kind'].as_string() == 'document',
        Resource.source['id'].as_integer() == did)
    if role not in MODERATORS:
        query = query.where(or_(Resource.status == 'published', Resource.author_id == member.user_id))
    existing = db.session.scalar(query.order_by(Resource.id).limit(1))
    if existing:
        return serialize(existing, room, member, role)
    source = source_data(room.token, 'document', doc)
    origin = current_app.config.get('PUBLIC_APP_URL') or request.url_root
    row = Resource(room_id=room.id, author_id=member.user_id, folder_id=folder_id,
        title=doc.title, description='Live document. Open it to edit and review the latest version.',
        kind='link', content=urljoin(origin.rstrip('/') + '/', source['url']), tags=['Live document'],
        source={'kind': 'document', 'id': doc.id}, version='Live',
        status='pending' if room.require_upload_approval and role not in MODERATORS else 'published')
    db.session.add(row)
    db.session.flush()
    record_action(room.id, member.user_id, 'resource.create', 'resource', row.id, 'Live document shared to the resource library.')
    if row.status == 'published':
        credit(room.id, member.user_id, 'resource', row.id, row.title)
    db.session.commit()
    socketio.emit('room:changed', {'area': 'library'}, to=f'workspace:{room.id}')
    return serialize(row, room, member, role), 201
