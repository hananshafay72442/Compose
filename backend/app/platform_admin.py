from flask import Blueprint,current_app,request
from sqlalchemy import select,func
from .auth.services import session_user,recently_authenticated
from .extensions import db
from .models import Room,RoomReport,RoomAudit,User
from .models.messaging import utc_now
from .rooms.permissions import RoomAccessError
from .rooms.moderation_services import record_action,reason_text
from .messaging.events import changed,room_changed
from .messaging.file_rules import discard_file

platform_bp=Blueprint('platform_admin',__name__,url_prefix='/api/platform-admin')

def authorized(user):
    ids=str(current_app.config.get('PLATFORM_ADMIN_USER_IDS','')).split(',')
    return user is not None and str(user.id) in {x.strip() for x in ids}

def require_platform(write=False):
    user=session_user()
    if not authorized(user): raise RoomAccessError('Platform administrator access required.',403)
    if write and not recently_authenticated(): raise RoomAccessError('Sign in again before performing sensitive actions.',403)
    return user

@platform_bp.errorhandler(RoomAccessError)
def error(exc):
    db.session.rollback()
    return {'error':str(exc)},exc.status

@platform_bp.after_request
def private(response):
    response.headers['Cache-Control']='private, no-store'
    return response

@platform_bp.get('/status')
def status():
    return {'enabled':authorized(session_user())}

@platform_bp.get('')
def overview():
    require_platform()
    reports=db.session.scalars(select(RoomReport).where(RoomReport.status=='pending').order_by(RoomReport.id).limit(100)).all()
    rooms=db.session.scalars(select(Room).where(Room.archived_at.is_not(None)).order_by(Room.id.desc()).limit(100)).all()
    audit=db.session.scalars(select(RoomAudit).where(RoomAudit.action.startswith('platform.')).order_by(RoomAudit.id.desc()).limit(100)).all()
    return {'roomCount':db.session.scalar(select(func.count()).select_from(Room)),
            'userCount':db.session.scalar(select(func.count()).select_from(User)),
            'reports':[{'id':r.id,'roomId':r.room_id,'reason':r.reason,'body':None if r.message.deleted_at else r.message.body,'attachment':r.message.attachment.original_name if r.message.attachment and not r.message.deleted_at else None} for r in reports],
            'archived':[{'id':r.id,'name':r.room_name} for r in rooms],
            'audit':[{'id':r.id,'actor':r.actor.name if r.actor else 'Deleted account','action':r.action,'target':r.target_id,'reason':r.reason,'createdAt':r.created_at.isoformat()+'Z'} for r in audit]}

def payload():
    data=request.get_json(silent=True)
    if not isinstance(data,dict): raise RoomAccessError('Send a decision.')
    return data

@platform_bp.patch('/reports/<int:rid>')
def report(rid):
    user=require_platform(True)
    row=db.session.get(RoomReport,rid,with_for_update=True)
    if not row or row.status!='pending': raise RoomAccessError('Pending report not found.',404)
    data=payload()
    reason=reason_text(data)
    decision=data.get('decision')
    if decision not in ('remove','dismiss'): raise RoomAccessError('Invalid decision.')
    message=row.message
    if decision=='remove':
        message.deleted_at=message.deleted_at or utc_now()
        db.session.execute(db.update(RoomReport).where(RoomReport.message_id==message.id,RoomReport.status=='pending').values(status='removed'))
    else: row.status='dismissed'
    record_action(row.room_id,user.id,'platform.report.'+decision,'report',rid,reason)
    db.session.commit()
    if decision=='remove': discard_file(message.attachment)
    changed(row.room_id,message.group_id)
    return {'ok':True}

@platform_bp.post('/rooms/<int:rid>/restore')
def restore(rid):
    user=require_platform(True)
    room=db.session.get(Room,rid,with_for_update=True)
    if not room or not room.archived_at: raise RoomAccessError('Archived room not found.',404)
    reason=reason_text(payload())
    room.archived_at=None
    record_action(rid,user.id,'platform.room.restore','room',rid,reason)
    db.session.commit()
    room_changed(rid)
    return {'ok':True}
