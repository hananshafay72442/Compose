import json
from datetime import timedelta, timezone
from zoneinfo import ZoneInfo
from sqlalchemy import select, and_, update
from sqlalchemy.exc import IntegrityError
from flask import current_app
from ..extensions import db, socketio
from ..models import RoomAlertSetting, RoomMember
from ..models.events import RoomEvent, EventReminderPreference
from ..models.notifications import UserSettings, EventNotification, PushSubscription, PushDelivery
from ..models.messaging import utc_now


def notification_data(row):
    event = row.event
    return {'id': row.id, 'title': event.title, 'roomName': event.room.room_name,
            'startsAt': event.starts_at.isoformat() + 'Z', 'kind': row.kind,
            'read': row.read_at is not None, 'createdAt': row.created_at.isoformat() + 'Z',
            'url': f'/dashboard/events?event={event.id}', 'eventId': event.id}


def notification_query(user_id=None):
    query = select(EventNotification).join(RoomEvent).join(RoomMember, and_(RoomMember.room_id == RoomEvent.room_id, RoomMember.user_id == EventNotification.user_id)).where(
        EventNotification.dismissed_at.is_(None), RoomEvent.cancelled_at.is_(None), EventNotification.event_version == RoomEvent.version,
        ~select(RoomAlertSetting.room_id).where(RoomAlertSetting.room_id == RoomEvent.room_id,
            RoomAlertSetting.user_id == EventNotification.user_id).exists())
    return query.where(EventNotification.user_id == user_id) if user_id is not None else query


def generate_due(now=None, user_id=None):
    now = now or utc_now()
    query = select(RoomEvent, RoomMember, UserSettings, EventReminderPreference).join(RoomMember, RoomMember.room_id == RoomEvent.room_id).outerjoin(
        UserSettings, UserSettings.user_id == RoomMember.user_id).outerjoin(EventReminderPreference, and_(EventReminderPreference.user_id == RoomMember.user_id, EventReminderPreference.event_id == RoomEvent.id)).where(
        RoomEvent.cancelled_at.is_(None), RoomEvent.starts_at > now, RoomEvent.starts_at <= now + timedelta(days=7),
        ~select(RoomAlertSetting.room_id).where(RoomAlertSetting.room_id == RoomEvent.room_id,
            RoomAlertSetting.user_id == RoomMember.user_id).exists())
    if user_id is not None:
        query = query.where(RoomMember.user_id == user_id)
    inserted, affected = 0, set()
    for event, member, settings, preference in db.session.execute(query).all():
        kinds = []
        if event.starts_at - timedelta(hours=1) <= now:
            kinds.append('hour')
        minutes = preference.minutes if preference else settings.reminder_minutes if settings else 30
        enabled = settings.notifications_enabled if settings else True
        due = event.starts_at - timedelta(minutes=minutes)
        # Do not manufacture a personal reminder whose time passed before the
        # event was created or this member joined. The room's hour notice catches up.
        joined = member.joined_at.replace(tzinfo=None)
        if enabled and minutes not in (0, 60) and max(joined, event.created_at) <= due <= now:
            kinds.append('personal')
        for kind in kinds:
            exists = db.session.scalar(select(EventNotification.id).where(
                EventNotification.event_id == event.id, EventNotification.user_id == member.user_id,
                EventNotification.event_version == event.version, EventNotification.kind == kind))
            if exists:
                continue
            try:
                with db.session.begin_nested():
                    db.session.add(EventNotification(event_id=event.id, user_id=member.user_id, event_version=event.version, kind=kind))
                    db.session.flush()
                inserted += 1
                affected.add(member.user_id)
            except IntegrityError:
                # Multiple web/worker processes can discover the same due time.
                pass
    db.session.commit()
    for recipient in affected:
        socketio.emit('notifications:changed', {}, to=f'user:{recipient}')
    return inserted


def queue_push(now):
    query = notification_query().join(UserSettings, UserSettings.user_id == EventNotification.user_id).join(
        PushSubscription, PushSubscription.user_id == EventNotification.user_id).add_columns(PushSubscription.id).where(
        RoomEvent.starts_at > now, UserSettings.push_enabled.is_(True), UserSettings.notifications_enabled.is_(True))
    queued = select(PushDelivery.id).where(
        PushDelivery.notification_id == EventNotification.id,
        PushDelivery.subscription_id == PushSubscription.id).exists()
    for notification, subscription_id in db.session.execute(query.where(~queued)).all():
        try:
            with db.session.begin_nested():
                db.session.add(PushDelivery(notification_id=notification.id, subscription_id=subscription_id, available_at=now))
                db.session.flush()
        except IntegrityError:
            pass
    db.session.commit()


def deliver_push(now=None, sender=None):
    from pywebpush import webpush, WebPushException
    from .routes import valid_endpoint
    now = now or utc_now()
    if not current_app.config.get('VAPID_PRIVATE_KEY') or not current_app.config.get('VAPID_SUBJECT'):
        return 0
    sender = sender or webpush
    queue_push(now)
    ids = db.session.scalars(select(PushDelivery.id).where(PushDelivery.sent_at.is_(None), PushDelivery.available_at <= now, PushDelivery.attempts < 5).order_by(PushDelivery.id).limit(25)).all()
    sent = 0
    for delivery_id in ids:
        claim = db.session.execute(update(PushDelivery).where(PushDelivery.id == delivery_id, PushDelivery.sent_at.is_(None), PushDelivery.available_at <= now,
            PushDelivery.attempts < 5).values(available_at=now + timedelta(minutes=5), attempts=PushDelivery.attempts + 1))
        db.session.commit()
        if claim.rowcount != 1:
            continue
        db.session.expire_all()
        delivery = db.session.get(PushDelivery, delivery_id)
        if delivery is None:
            continue
        note, subscription = delivery.notification, delivery.subscription
        event = note.event
        settings = db.session.get(UserSettings, note.user_id)
        member = db.session.get(RoomMember, (event.room_id, note.user_id))
        if (subscription is None or subscription.user_id != note.user_id or member is None or event.cancelled_at
                or note.event_version != event.version or event.starts_at <= now or settings is None
                or not settings.notifications_enabled or not settings.push_enabled
                or db.session.get(RoomAlertSetting, (event.room_id, note.user_id))):
            delivery.sent_at = now  # Suppressed permanently; this is no longer an eligible delivery.
            db.session.commit()
            continue
        content = notification_data(note)
        # OS notifications use one stable tag so a retried delivery replaces itself.
        start = event.starts_at.replace(tzinfo=timezone.utc).astimezone(ZoneInfo(settings.timezone))
        payload = {'title': event.title, 'body': f'{event.room.room_name} · Starts {start:%d %b %Y, %H:%M %Z}',
                   'url': content['url'], 'tag': f'compose-reminder-{note.id}', 'notificationId': note.id}
        try:
            valid_endpoint(subscription.endpoint)
            sender(subscription_info={'endpoint': subscription.endpoint, 'keys': {'p256dh': subscription.p256dh, 'auth': subscription.auth}},
                   data=json.dumps(payload), vapid_private_key=current_app.config['VAPID_PRIVATE_KEY'],
                   vapid_claims={'sub': current_app.config['VAPID_SUBJECT']}, ttl=max(1, min(3600, int((event.starts_at - now).total_seconds()))), timeout=5)
            delivery.sent_at = now
            sent += 1
        except WebPushException as error:
            status = getattr(getattr(error, 'response', None), 'status_code', None)
            if status in (404, 410):
                db.session.execute(db.delete(PushDelivery).where(PushDelivery.subscription_id == subscription.id))
                db.session.delete(subscription)
            else:
                delivery.available_at = now + timedelta(seconds=min(600, 30 * 2 ** delivery.attempts))
                current_app.logger.warning('Push delivery %s will be retried (HTTP %s).', delivery_id, status)
        except Exception:
            delivery.available_at = now + timedelta(seconds=min(600, 30 * 2 ** delivery.attempts))
            current_app.logger.warning('Push delivery %s could not be sent; retry scheduled.', delivery_id)
        db.session.commit()
    return sent
