from datetime import datetime,timedelta
from sqlalchemy import select,or_,cast,String
from sqlalchemy.orm import joinedload,load_only
from flask import request
from . import rooms_bp
from .permissions import require_room, RoomAccessError
from .work_sources import source_data, resolve_sources
from ..extensions import db
from ..models import Resource,ResourceFolder,RoomMessage,RoomGroup,RoomTask,RoomDeadline,Note,Recording,Announcements,MessageAttachment,RoomAudit,User,RoomDocument

def date_arg(name):
    raw=request.args.get(name)
    if not raw: return None
    try: return datetime.strptime(raw,'%Y-%m-%d')
    except ValueError: raise RoomAccessError('Invalid date filter.') from None

@rooms_bp.get('/<token>/search')
def search(token):
    room,member,_=require_room(token=token)
    term=request.args.get('q','').strip()[:200]
    topic=request.args.get('topic','').strip()[:100]
    kind=request.args.get('kind','all')
    author=request.args.get('author','')
    start,end=date_arg('from'),date_arg('to')
    if start and end and start>end: raise RoomAccessError('Invalid date range.')
    if end and end.year==9999 and end.month==12 and end.day==31: raise RoomAccessError('Invalid date range.')
    try:
        aid=int(author) if author else None
        offset=int(request.args.get('offset',0))
        if not 0<=offset<=1000 or (aid is not None and not 0<aid<=2147483647): raise ValueError()
    except ValueError: raise RoomAccessError('Invalid search filter.') from None
    from ..moellim.sharing import room_deadlines_for
    specs=[
      ('document',RoomDocument,select(RoomDocument).where(RoomDocument.room_id==room.id),RoomDocument.author_id,RoomDocument.created_at,[RoomDocument.title,RoomDocument.search_text],[RoomDocument.topic]),
      ('resource',Resource,select(Resource).outerjoin(ResourceFolder,Resource.folder_id==ResourceFolder.id).where(Resource.room_id==room.id,Resource.status=='published'),Resource.author_id,Resource.created_at,[Resource.title,Resource.description,Resource.content,cast(Resource.tags,String)],[ResourceFolder.name,cast(Resource.tags,String)]),
      ('message',RoomMessage,select(RoomMessage).join(RoomGroup,RoomMessage.group_id==RoomGroup.id).where(RoomMessage.room_id==room.id,RoomMessage.deleted_at.is_(None),RoomMessage.review_status=='published'),RoomMessage.sender_id,RoomMessage.created_at,[RoomMessage.body],[RoomGroup.name]),
      ('file',MessageAttachment,select(MessageAttachment).join(RoomMessage).join(RoomGroup,RoomMessage.group_id==RoomGroup.id).where(RoomMessage.room_id==room.id,RoomMessage.deleted_at.is_(None),RoomMessage.review_status=='published'),RoomMessage.sender_id,RoomMessage.created_at,[MessageAttachment.original_name,RoomMessage.body],[RoomGroup.name]),
      ('task',RoomTask,select(RoomTask).where(RoomTask.room_id==room.id),RoomTask.creator_id,RoomTask.created_at,[RoomTask.title,RoomTask.description],[RoomTask.category]),
      ('deadline',RoomDeadline,room_deadlines_for(member.user_id, room.id),RoomDeadline.creator_id,RoomDeadline.created_at,[RoomDeadline.title,RoomDeadline.description],[]),
      ('video-note',Note,select(Note).join(Recording).where(Recording.room_id==room.id,Note.parent_id.is_(None)),Note.author_id,Note.created_at,[Note.title,Note.content],[Recording.title]),
      ('announcement',Announcements,select(Announcements).where(Announcements.room_id==room.id),Announcements.creator_id,Announcements.created_at,[Announcements.title,Announcements.announcement],[])]
    if kind not in ('all',*(s[0] for s in specs)): raise RoomAccessError('Invalid content type.')
    candidates=[]
    models={s[0]:s[1] for s in specs}
    for name,model,query,author_col,date_col,fields,topics in specs:
        if kind not in ('all',name): continue
        if term: query=query.where(or_(*(c.icontains(term,autoescape=True) for c in fields)))
        if topic:
            if not topics: continue
            query=query.where(or_(*(c.icontains(topic,autoescape=True) for c in topics)))
        if aid is not None: query=query.where(author_col==aid)
        if start: query=query.where(date_col>=start)
        if end: query=query.where(date_col<end+timedelta(days=1))
        rows=db.session.execute(query.with_only_columns(model.id,author_col,date_col,maintain_column_froms=True).order_by(date_col.desc(),model.id.desc()).limit(offset+51))
        candidates.extend((created,name,rid,author_id) for rid,author_id,created in rows)
    candidates.sort(key=lambda x:(x[0],x[1],x[2]),reverse=True)
    page=candidates[offset:offset+50]
    authors={r[3] for r in page if r[3] is not None}
    names=dict(db.session.execute(select(User.id,User.name).where(User.id.in_(authors))).all()) if authors else {}
    loaded={}
    for name in {r[1] for r in page}:
        model=models[name]
        ids=[r[2] for r in page if r[1]==name]
        # Retain the original room/published visibility constraints when hydrating.
        query=next(s[2] for s in specs if s[0]==name).where(model.id.in_(ids))
        if name=='file': query=query.options(joinedload(MessageAttachment.message).load_only(RoomMessage.group_id))
        if name=='document': query=query.options(load_only(RoomDocument.id,RoomDocument.title))
        loaded.update(((name,row.id),row) for row in db.session.scalars(query))
    items=[]
    for created,name,rid,author_id in page:
        row=loaded.get((name,rid))
        if row is not None:
            items.append({**source_data(room.token,name,row),'author':names.get(author_id,'Deleted account'),'createdAt':created.isoformat()+'Z'})
    return {'items':items,'nextOffset':offset+50 if len(candidates)>offset+50 else None}

@rooms_bp.get('/<token>/activity')
def activity(token):
    room,_,_=require_room(token=token)
    try:
        before=int(request.args.get('before',2147483647))
        if not 1<=before<=2147483647: raise ValueError()
    except ValueError: raise RoomAccessError('Invalid activity page.') from None
    allowed=('resource.upload','resource.edit','resource.approve','file.upload','submission.approve','task.create','task.edit','task.assign','deadline.create','deadline.edit','announcement.create','document.edit')
    rows=db.session.execute(select(RoomAudit,User.name).outerjoin(User,User.id==RoomAudit.actor_id)
        .where(RoomAudit.room_id==room.id,RoomAudit.id<before,RoomAudit.action.in_(allowed))
        .order_by(RoomAudit.id.desc()).limit(201)).all()
    sources=resolve_sources(room,[{'kind':row.target_type,'id':row.target_id} for row,_ in rows[:200]])
    items=[]
    for row,name in rows[:200]:
        source=sources.get((row.target_type,row.target_id))
        if source: items.append({'id':row.id,'action':row.action,'actor':name if name is not None else 'Deleted account','createdAt':row.created_at.isoformat()+'Z','source':source})
    return {'items':items,'nextCursor':rows[199][0].id if len(rows)>200 else None}
