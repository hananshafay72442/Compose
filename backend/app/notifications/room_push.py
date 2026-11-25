"""Deliver room activity to opted-in devices independently of open tabs."""
import json
from datetime import timedelta
from flask import current_app
from sqlalchemy import select,update
from ..extensions import db
from ..models import (Room,RoomMember,RoomAlert,RoomAlertSetting,RoomDeadline,RoomTask,
                      RoomPushDelivery,PushDelivery,PushSubscription,UserSettings)
from ..models.messaging import utc_now
from .room_alerts import generate_deadline_alerts,alert_data

LABELS={'due':'Deadline reminder','mention':'New mention','reply':'New reply',
        'assignment':'Task assignment','approval':'Review decision'}

def generate_offline_deadlines(now=None):
    now=now or utc_now()
    # Generate notices for all eligible room members, not just signed-in browsers.
    candidates=select(RoomMember.user_id).join(RoomDeadline,RoomDeadline.room_id==RoomMember.room_id).join(Room,Room.id==RoomMember.room_id).where(
        Room.archived_at.is_(None),RoomDeadline.completed_at.is_(None),RoomDeadline.due_at>now,RoomDeadline.due_at<=now+timedelta(hours=24))
    tasks=select(RoomTask.assignee_id).join(Room,Room.id==RoomTask.room_id).where(
        Room.archived_at.is_(None),RoomTask.assignee_id.is_not(None),RoomTask.status!='completed',
        RoomTask.due_at>now,RoomTask.due_at<=now+timedelta(hours=24))
    for uid in set(db.session.scalars(candidates.union(tasks)).all()):
        generate_deadline_alerts(uid)

def eligible(alert,sub,now):
    if not alert or not sub or sub.user_id!=alert.user_id or alert.read_at or alert.created_at<now-timedelta(days=1):
        return False
    room=db.session.get(Room,alert.room_id)
    settings=db.session.get(UserSettings,alert.user_id)
    if (not room or room.archived_at or not settings or not settings.notifications_enabled or not settings.push_enabled
        or not db.session.get(RoomMember,(alert.room_id,alert.user_id)) or db.session.get(RoomAlertSetting,(alert.room_id,alert.user_id))):
        return False
    if alert.kind=='due':
        source=alert.source
        model=RoomDeadline if source.get('kind')=='deadline' else RoomTask if source.get('kind')=='task' else None
        row=db.session.get(model,source.get('id')) if model else None
        if not row or row.room_id!=room.id or not row.due_at or row.due_at<=now:
            return False
        if model is RoomDeadline and row.completed_at or model is RoomTask and (row.status=='completed' or row.assignee_id!=alert.user_id):
            return False
        if alert.event_key!=f"due:{source['kind']}:{row.id}:{row.due_at.isoformat()}":
            return False
    return True

def deliver_room_push(now=None,sender=None):
    from pywebpush import webpush,WebPushException
    from .routes import valid_endpoint
    now=now or utc_now()
    if not all(current_app.config.get(key) for key in ('VAPID_PRIVATE_KEY','VAPID_PUBLIC_KEY','VAPID_SUBJECT')):
        return 0
    sender=sender or webpush
    pending=select(RoomPushDelivery.id).where(RoomPushDelivery.sent_at.is_(None),RoomPushDelivery.available_at<=now,RoomPushDelivery.attempts<5).order_by(RoomPushDelivery.id).limit(25)
    ids=db.session.scalars(pending).all()
    sent=0
    for did in ids:
        claim=db.session.execute(update(RoomPushDelivery).where(RoomPushDelivery.id==did,RoomPushDelivery.sent_at.is_(None),
            RoomPushDelivery.available_at<=now,RoomPushDelivery.attempts<5).values(attempts=RoomPushDelivery.attempts+1,available_at=now+timedelta(minutes=5)))
        db.session.commit()
        if claim.rowcount!=1: continue
        job=db.session.get(RoomPushDelivery,did,populate_existing=True)
        if not job: continue
        alert=db.session.get(RoomAlert,job.alert_id)
        sub=db.session.get(PushSubscription,job.subscription_id)
        if not eligible(alert,sub,now):
            job.sent_at=now
            db.session.commit()
            continue
        content=alert_data(alert,db.session.get(Room,alert.room_id))
        # Do not reveal private room names or message contents on a lock screen.
        payload={'title':'Compose · '+LABELS.get(alert.kind,'Room activity'),'body':'Open Compose to view this notification.',
                 'url':content['url'],'tag':f'compose-room-{alert.id}','notificationId':-alert.id}
        try:
            valid_endpoint(sub.endpoint)
            sender(subscription_info={'endpoint':sub.endpoint,'keys':{'p256dh':sub.p256dh,'auth':sub.auth}},data=json.dumps(payload),
                   vapid_private_key=current_app.config['VAPID_PRIVATE_KEY'],vapid_claims={'sub':current_app.config['VAPID_SUBJECT']},ttl=3600,timeout=5)
            job.sent_at=now
            sent+=1
        except WebPushException as exc:
            status=getattr(getattr(exc,'response',None),'status_code',None)
            if status in (404,410):
                for model in (RoomPushDelivery,PushDelivery):
                    db.session.execute(db.delete(model).where(model.subscription_id==sub.id))
                db.session.delete(sub)
            else:
                job.available_at=now+timedelta(seconds=min(600,30*2**job.attempts))
        except Exception:
            job.available_at=now+timedelta(seconds=min(600,30*2**job.attempts))
            current_app.logger.warning('Room push delivery %s retry scheduled.',did)
        db.session.commit()
    return sent
