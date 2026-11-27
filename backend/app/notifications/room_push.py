"""Deliver room activity to opted-in devices independently of open tabs."""
import json
from datetime import timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
from flask import current_app
from sqlalchemy import select,update
from ..extensions import db
from ..models import (Room,RoomMember,RoomAlert,RoomAlertSetting,RoomDeadline,RoomTask,
                      RoomPushDelivery,PushDelivery,PushSubscription,UserSettings,RoomGroup,Resource,Note)
from ..models.messaging import RoomMessage, utc_now
from .room_alerts import alert_data, deadline_reminder_minutes, generate_deadline_alerts

LABELS={'due':'Deadline reminder','message':'New message','mention':'New mention','reply':'New reply',
        'assignment':'Task assignment','approval':'Review decision'}

def push_configured():
    return all(current_app.config.get(key) for key in ('VAPID_PRIVATE_KEY', 'VAPID_PUBLIC_KEY', 'VAPID_SUBJECT'))


def generate_offline_deadlines(now=None):
    now=now or utc_now()
    # Generate notices for all eligible room members, not just signed-in browsers.
    candidates=select(RoomMember.user_id).join(RoomDeadline,RoomDeadline.room_id==RoomMember.room_id).join(Room,Room.id==RoomMember.room_id).where(
        Room.archived_at.is_(None),RoomDeadline.completed_at.is_(None),RoomDeadline.due_at>now,RoomDeadline.due_at<=now+timedelta(days=7))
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
    if alert.kind != 'due' and alert.created_at < now - timedelta(days=1):
        return None
    room=db.session.get(Room,alert.room_id)
    settings=db.session.get(UserSettings,alert.user_id)
    if (not room or room.archived_at or not settings or not settings.notifications_enabled or not settings.push_enabled
        or not db.session.get(RoomMember,(alert.room_id,alert.user_id)) or db.session.get(RoomAlertSetting,(alert.room_id,alert.user_id))):
        return None
    if alert.kind in ('message','mention','reply') and alert.source.get('kind') == 'message':
        message = db.session.get(RoomMessage, alert.source.get('id'))
        if not message or message.room_id != room.id or message.deleted_at or message.review_status != 'published':
            return None
    ready_at = now
    expires_at = None
    if alert.kind=='due':
        source=alert.source
        model=RoomDeadline if source.get('kind')=='deadline' else RoomTask if source.get('kind')=='task' else None
        row=db.session.get(model,source.get('id')) if model else None
        if not row or row.room_id!=room.id or not row.due_at or row.due_at<=now:
            return None
        if model is RoomDeadline and row.completed_at or model is RoomTask and (row.status=='completed' or row.assignee_id!=alert.user_id):
            return None
        if alert.event_key!=f"due:{source['kind']}:{row.id}:{row.due_at.isoformat()}":
            return None
        if model is RoomDeadline:
            minutes = deadline_reminder_minutes(settings)
            if not minutes:
                return None
            ready_at = row.due_at - timedelta(minutes=minutes)
        expires_at = row.due_at
    return ready_at, expires_at

def preview(value, limit=240):
    """Plain-text, bounded notification previews (including Unicode)."""
    value = ' '.join((value or '').split())
    return value if len(value) <= limit else value[:limit-1] + '…'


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


def push_content(alert, room):
    """Resolve the live, authorized source, not a potentially stale preview.

    The worker has already rechecked subscription ownership, room membership,
    user preferences, mute state and deadline eligibility. Each alert keeps a
    unique tag and its existing source URL.
    """
    source = alert.source or {}
    kind = source.get('kind')
    item_id = source.get('id')
    label = LABELS.get(alert.kind, 'Room activity')
    context = preview(room.room_name, 60)
    body = None
    title = None
    if kind == 'message' and alert.kind in ('message', 'mention', 'reply'):
        message = db.session.get(RoomMessage, item_id)
        if not message or message.room_id != room.id or message.deleted_at or message.review_status != 'published':
            return None
        group = db.session.get(RoomGroup, message.group_id)
        group_name = preview(group.name, 36) if group and group.room_id == room.id else ''
        if group_name:
            context += ' · ' + group_name
        text = preview(message.body)
        if message.kind == 'share':
            from ..rooms.work_sources import resolve_source
            linked = resolve_source(room, message.work_source)
            if not linked:
                return None
            text = preview(linked['title'], 120) + (f' — {text}' if text else '')
            label = 'Shared ' + ('resource' if linked['kind'] == 'resource' else linked['kind'])
        if message.attachment:
            filename = preview(message.attachment.original_name, 100)
            if alert.kind == 'message':
                label = 'New attachment'
            text = f'File: {filename}' + (f' — {text}' if text else '')
        sender = preview(message.sender.name, 48) or 'Room member'
        if alert.kind == 'mention':
            title = f'{sender} mentioned you'
        elif alert.kind == 'reply':
            title = f'{sender} replied'
        else:
            title = sender + (f' · {group_name}' if group_name else '')
        body = text or 'Shared a message'
    elif kind in ('deadline','task'):
        model = RoomDeadline if kind == 'deadline' else RoomTask
        item = db.session.get(model, item_id)
        if not item or item.room_id != room.id:
            return None
        if kind == 'task' and (item.assignee_id != alert.user_id or item.status == 'completed'):
            return None
        if kind == 'task' and alert.kind == 'due':
            label = 'Task reminder'
        settings = db.session.get(UserSettings, alert.user_id)
        due = due_label(item.due_at, settings)
        body = preview(item.title, 150)
        if due:
            body += '\nDue: ' + due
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
    else:
        body = preview(alert.title,150) or 'Room activity'
    content = alert_data(alert, room)
    # Android already supplies the application name. Keep useful content first
    # so collapsed notifications show the message or deadline, not metadata.
    return {'title': preview(title or label, 96), 'body': body + '\n' + context,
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
