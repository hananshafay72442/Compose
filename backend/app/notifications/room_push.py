"""Deliver room activity to opted-in devices independently of open tabs."""
import json
from datetime import timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
from flask import current_app
from sqlalchemy import select,update
from ..extensions import db
from ..models import (Announcements,Room,RoomMember,RoomAlert,RoomAlertSetting,RoomDeadline,RoomTask,
                      RoomPushDelivery,PushDelivery,PushSubscription,UserSettings,Resource,Note)
from ..models.messaging import RoomMessage, utc_now
from ..models.meetings import RoomMeeting
from .room_alerts import alert_data, deadline_reminder_minutes, generate_deadline_alerts, preview

LABELS={'due15':'Due in 15 minutes', 'due_now':'Deadline reached', 'due':'Deadline reminder','message':'New message','mention':'New mention','reply':'New reply',
        'announcement':'New announcement','deadline_created':'New deadline','meeting':'Meeting started',
        'assignment':'Task assignment','approval':'Review decision'}

def push_configured():
    return all(current_app.config.get(key) for key in ('VAPID_PRIVATE_KEY', 'VAPID_PUBLIC_KEY', 'VAPID_SUBJECT'))


def generate_offline_deadlines(now=None):
    now=now or utc_now()
    # Generate notices for all eligible room members, not just signed-in browsers.
    candidates=select(RoomMember.user_id).join(RoomDeadline,RoomDeadline.room_id==RoomMember.room_id).join(Room,Room.id==RoomMember.room_id).where(
        Room.archived_at.is_(None),RoomDeadline.completed_at.is_(None),RoomDeadline.due_at>now-timedelta(hours=24),RoomDeadline.due_at<=now+timedelta(days=7))
    tasks=select(RoomTask.assignee_id).join(Room,Room.id==RoomTask.room_id).where(
        Room.archived_at.is_(None),RoomTask.assignee_id.is_not(None),RoomTask.status!='completed',
        RoomTask.due_at>now,RoomTask.due_at<=now+timedelta(hours=24))
    for uid in set(db.session.scalars(candidates.union(tasks)).all()):
        generate_deadline_alerts(uid, now=now)

def delivery_window(alert, sub, now):
    if not alert or not sub or sub.user_id != alert.user_id:
        return None
    # Chat pushes are per-message, even if an in-app alert was opened before
    # the worker delivered it. Other alert types retain read suppression.
    if alert.read_at and alert.kind not in ('message','mention','reply'):
        return None
    if alert.kind not in ('due','due15','due_now') and alert.created_at < now - timedelta(days=1):
        return None
    room=db.session.get(Room,alert.room_id)
    settings=db.session.get(UserSettings,alert.user_id)
    member = db.session.get(RoomMember, (alert.room_id, alert.user_id))
    if (not room or room.archived_at or not settings or not settings.notifications_enabled or not settings.push_enabled
        or not member or db.session.get(RoomAlertSetting,(alert.room_id,alert.user_id))):
        return None
    if alert.source.get('kind') == 'deadline':
        from ..models.deadlines import due_since_join
        deadline = db.session.get(RoomDeadline, alert.source.get('id'))
        if not deadline or deadline.room_id != room.id or not due_since_join(deadline, member):
            return None
    if alert.kind in ('message','mention','reply') and alert.source.get('kind') == 'message':
        message = db.session.get(RoomMessage, alert.source.get('id'))
        if not message or message.room_id != room.id or message.deleted_at or message.review_status != 'published':
            return None
    ready_at = now
    expires_at = None
    if alert.kind == 'meeting':
        meeting = db.session.get(RoomMeeting, alert.room_id)
        if not meeting or meeting.code != alert.source.get('id') or meeting.expires_at <= now:
            return None
        expires_at = meeting.expires_at
    if alert.kind in ('due','due15','due_now'):
        source=alert.source
        model=RoomDeadline if source.get('kind')=='deadline' else RoomTask if source.get('kind')=='task' else None
        row=db.session.get(model,source.get('id')) if model else None
        if not row or row.room_id!=room.id or not row.due_at or (row.due_at<=now and alert.kind != 'due_now'):
            return None
        if model is RoomDeadline and row.completed_at or model is RoomTask and (row.status=='completed' or row.assignee_id!=alert.user_id):
            return None
        if alert.event_key!=f"{alert.kind}:{source['kind']}:{row.id}:{row.due_at.isoformat()}":
            return None
        if model is RoomDeadline:
            if row.is_event and row.due_at <= now:
                return None
            from ..models.deadlines import DeadlineCompletion
            from .deadline_schedule import window
            from ..moellim.sharing import matching_activity
            remote = matching_activity(row.id, alert.user_id)
            if (remote and remote.completed_at) or db.session.get(DeadlineCompletion, (row.id, alert.user_id)):
                return None
            timing = window(alert.kind, row.due_at, settings, due_date=row.due_date, due_timezone=row.due_timezone)
            if timing is None or now >= timing[1]:
                return None
            return timing
        expires_at = row.due_at
    return ready_at, expires_at

def due_label(value, settings):
    if value is None:
        return None
    try:
        zone = ZoneInfo(settings.timezone if settings else 'UTC')
    except (ZoneInfoNotFoundError, ValueError, TypeError):
        zone = timezone.utc
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(zone).strftime('%d %b %Y, %I:%M %p %Z')


def chat_push_content(alert, room):
    content = alert_data(alert, room)
    chat = content.get('chat')
    if not chat:
        return None
    return {
        'title': chat['name'],
        'body': f"{chat['sender']}: {chat['preview']}",
        'sender': chat['sender'],
        'preview': chat['preview'],
        'tag': f"compose-chat-{alert.user_id}-{room.id}-{chat['groupId']}",
        'chatMessageId': chat['messageId'],
        'url': content['url'],
        'notificationId': content['id'],
    }


def push_content(alert, room):
    """Build a preview from the live source after checking delivery eligibility."""
    source = alert.source or {}
    kind = source.get('kind')
    item_id = source.get('id')
    if kind == 'message' and alert.kind in ('message', 'mention', 'reply'):
        return chat_push_content(alert, room)

    label = LABELS.get(alert.kind, 'Room activity')
    context = preview(room.room_name, 60)
    if kind in ('deadline','task'):
        model = RoomDeadline if kind == 'deadline' else RoomTask
        item = db.session.get(model, item_id)
        if not item or item.room_id != room.id:
            return None
        if kind == 'task' and (item.assignee_id != alert.user_id or item.status == 'completed'):
            return None
        if kind == 'task' and alert.kind == 'due':
            label = 'Task reminder'
        settings = db.session.get(UserSettings, alert.user_id)
        is_event = kind == 'deadline' and item.is_event
        if is_event:
            label = 'New event' if alert.kind == 'deadline_created' else 'Event reminder'
        elif kind == 'deadline' and item.due_date and alert.kind == 'due_now':
            label = 'Today’s deadline'
        due = item.due_date.strftime('%d %b %Y') + ' · All day' if kind == 'deadline' and item.due_date else due_label(item.due_at, settings)
        body = preview(item.title, 150)
        if due:
            body += ('\n' if is_event else '\nDue: ') + due
    elif kind == 'announcement':
        item = db.session.get(Announcements, item_id)
        if not item or item.room_id != room.id:
            return None
        body = preview(item.title, 150)
    elif kind == 'submissions':
        message = db.session.get(RoomMessage, item_id)
        if not message or message.room_id != room.id or message.sender_id != alert.user_id or message.deleted_at:
            return None
        if message.review_status not in ('published','rejected'):
            return None
        label = 'File approved' if message.review_status == 'published' else 'File rejected'
        body = preview(message.attachment.original_name, 150) if message.attachment else 'Your file submission'
        if message.review_reason:
            body += '\n' + preview(message.review_reason, 120)
    elif kind == 'resource' and alert.kind == 'approval':
        resource = db.session.get(Resource, item_id)
        if not resource or resource.room_id != room.id or resource.author_id != alert.user_id:
            return None
        if resource.status not in ('published','rejected'):
            return None
        label = 'Resource approved' if resource.status == 'published' else 'Resource rejected'
        body = preview(resource.title, 150)
        if resource.reason:
            body += '\n' + preview(resource.reason, 120)
    elif kind == 'video-note':
        # The link targets the root discussion; the event key identifies the
        # actual note or reply that caused this notification.
        prefix, _, raw_id = alert.event_key.partition(':')
        if prefix != 'video-note' or not raw_id.isascii() or not raw_id.isdecimal() or len(raw_id)>10:
            return None
        note = db.session.get(Note, int(raw_id))
        if not note or note.recording.room_id != room.id or (note.parent_id or note.id) != item_id:
            return None
        label = 'Video mention' if alert.kind == 'mention' else 'Video reply'
        body = f'{preview(note.author_name,80)}: {preview(note.content)}'
        context += ' · ' + preview(note.recording.title or 'Video discussion',80)
    elif kind == 'room' and alert.kind == 'approval':
        label = 'Room access approved'
        body = preview(alert.title,150)
    elif kind == 'meeting':
        body = 'Open Compose to join the call.'
    else:
        body = preview(alert.title,150) or 'Room activity'
    content = alert_data(alert, room)
    # Android already supplies the application name. Keep useful content first
    # so collapsed notifications show the message or deadline, not metadata.
    return {'title': preview(label, 96), 'body': body + '\n' + context,
            'url':content['url'],'tag':f'compose-room-{alert.id}','notificationId':-alert.id}


def deliver_room_push(now=None,sender=None):
    from pywebpush import webpush,WebPushException
    from .routes import valid_endpoint
    now=now or utc_now()
    if not push_configured():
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
        window = delivery_window(alert, sub, now)
        if window is None:
            job.sent_at=now
            db.session.commit()
            continue
        ready_at, expires_at = window
        if ready_at > now:
            # A timing change can move an already queued reminder later.
            job.available_at = ready_at
            job.attempts -= 1
            db.session.commit()
            continue
        ttl = max(1, min(3600, int((expires_at - now).total_seconds()))) if expires_at else 3600
        payload=push_content(alert,db.session.get(Room,alert.room_id))
        if payload is None:
            job.sent_at=now
            db.session.commit()
            continue
        try:
            valid_endpoint(sub.endpoint)
            sender(subscription_info={'endpoint':sub.endpoint,'keys':{'p256dh':sub.p256dh,'auth':sub.auth}},data=json.dumps(payload),
                   vapid_private_key=current_app.config['VAPID_PRIVATE_KEY'],vapid_claims={'sub':current_app.config['VAPID_SUBJECT']},ttl=ttl,timeout=5)
            job.sent_at=now
            sent+=1
            current_app.logger.info('Room push delivery %s accepted by provider.',did)
        except WebPushException as exc:
            status=getattr(getattr(exc,'response',None),'status_code',None)
            current_app.logger.warning('Room push delivery %s rejected by provider (HTTP %s).',did,status)
            if status in (404,410):
                for model in (RoomPushDelivery,PushDelivery):
                    db.session.execute(db.delete(model).where(model.subscription_id==sub.id))
                db.session.delete(sub)
            else:
                job.available_at=now+timedelta(seconds=min(600,30*2**job.attempts))
        except Exception as exc:
            current_app.logger.warning('Room push delivery %s failed (%s).',did,type(exc).__name__)
            job.available_at=now+timedelta(seconds=min(600,30*2**job.attempts))
            current_app.logger.warning('Room push delivery %s retry scheduled.',did)
        db.session.commit()
    return sent
