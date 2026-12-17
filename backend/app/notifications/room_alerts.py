from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import joinedload

from ..extensions import db, socketio
from ..models import Room, RoomAlert, RoomAlertSetting, RoomDeadline, RoomGroup, RoomMember, RoomTask, PushSubscription, UserSettings, RoomPushDelivery
from ..models.messaging import RoomMessage, utc_now
from ..models.notifications import DEFAULT_DEADLINE_REMINDER_MINUTES


def deadline_reminder_minutes(settings):
    return settings.deadline_reminder_minutes if settings else DEFAULT_DEADLINE_REMINDER_MINUTES


def enqueue(room_id, user, key, kind, group, title, source):
    if db.session.get(RoomAlertSetting, (room_id, user)):
        return False
    try:
        with db.session.begin_nested():
            alert=RoomAlert(room_id=room_id, user_id=user, kind=kind, event_key=key,
                            group_key=group, title=title[:150], source=source)
            db.session.add(alert)
            db.session.flush()
            settings=db.session.get(UserSettings,user)
            if settings and settings.notifications_enabled and settings.push_enabled:
                for sub in db.session.scalars(select(PushSubscription).where(PushSubscription.user_id==user)):
                    db.session.add(RoomPushDelivery(alert_id=alert.id,subscription_id=sub.id))
    except IntegrityError:
        return False
    return True


def invalidate(users):
    for user in users:
        socketio.emit("notifications:changed", {}, to=f"user:{user}")


def generate_deadline_alerts(user, now=None):
    now = now or utc_now()
    from ..models.deadlines import active_for
    from .deadline_schedule import stages
    settings = db.session.get(UserSettings, user)
    for model, kind in ((RoomDeadline, 'deadline'), (RoomTask, 'task')):
        plan = stages(settings) if kind == 'deadline' else [('due', 1440)]
        for notice, lead in plan:
            query = select(model).join(Room, model.room_id == Room.id).join(RoomMember,
                (RoomMember.room_id == Room.id) & (RoomMember.user_id == user))
            query = query.where(Room.archived_at.is_(None))
            if notice == 'due_now':
                if kind == 'deadline':
                    from sqlalchemy import or_, and_
                    query = query.where(or_(
                        and_(RoomDeadline.due_date.is_(None), model.due_at <= now, model.due_at > now - timedelta(hours=24)),
                        and_(RoomDeadline.due_date.is_not(None), model.due_at > now, model.due_at < now + timedelta(days=2))))
                else:
                    query = query.where(model.due_at <= now, model.due_at > now - timedelta(hours=24))
            else:
                query = query.where(model.due_at > now, model.due_at <= now + timedelta(minutes=lead))
            if kind == 'deadline':
                from ..moellim.sharing import without_personal_copies
                query = without_personal_copies(query, user).where(
                    RoomDeadline.due_at >= RoomMember.joined_at, active_for(user, now))
            else:
                query = query.where(RoomTask.assignee_id == user, RoomTask.status != 'completed')
            rows = list(db.session.scalars(query))
            if kind == 'deadline':
                from .deadline_schedule import window
                rows = [row for row in rows if not row.due_date or (
                    (timing := window(notice, row.due_at, settings, due_date=row.due_date, due_timezone=row.due_timezone))
                    and timing[0] <= now < timing[1])]
            keyed = [(row, f"{notice}:{kind}:{row.id}:{row.due_at.isoformat()}") for row in rows]
            keys = [key for _, key in keyed]
            existing = set()
            for start in range(0, len(keys), 500):
                existing.update(db.session.execute(select(RoomAlert.room_id, RoomAlert.event_key).where(
                    RoomAlert.user_id == user, RoomAlert.event_key.in_(keys[start:start+500]))).all())
            for row, key in keyed:
                if (row.room_id, key) not in existing:
                    enqueue(row.room_id, user, key, notice, f"{kind}:{row.id}", row.title,
                            {'kind': kind, 'id': row.id})
    db.session.commit()


def room_alert_query(user):
    return select(RoomAlert, Room).join(Room, Room.id == RoomAlert.room_id).join(
        RoomMember, (RoomMember.room_id == Room.id) & (RoomMember.user_id == user)
    ).outerjoin(RoomAlertSetting, (RoomAlertSetting.room_id == Room.id) & (RoomAlertSetting.user_id == user)
    ).where(RoomAlert.user_id == user, RoomAlert.dismissed_at.is_(None), RoomAlertSetting.user_id.is_(None))


def preview(value, limit=240):
    value = ' '.join((value or '').split())
    return value if len(value) <= limit else value[:limit - 1] + '…'


def chat_alert_data(row, room):
    from ..rooms.work_sources import resolve_source

    query = (select(RoomMessage, RoomGroup.name)
        .join(RoomGroup, RoomGroup.id == RoomMessage.group_id)
        .options(joinedload(RoomMessage.sender), joinedload(RoomMessage.attachment))
        .where(RoomMessage.id == row.source.get('id'), RoomMessage.room_id == room.id,
               RoomGroup.room_id == room.id, RoomMessage.deleted_at.is_(None),
               RoomMessage.review_status == 'published'))
    result = db.session.execute(query).one_or_none()
    if result is None:
        return None
    message, group_name = result
    text = preview(message.body, 90)
    if message.kind == 'share':
        linked = resolve_source(room, message.work_source)
        if not linked:
            return None
        text = f"Shared {linked['kind']}: {linked['title']}" + (f' — {text}' if text else '')
    if message.attachment:
        text = f'File: {message.attachment.original_name}' + (f' — {text}' if text else '')
    prefix = {'mention': 'Mentioned you: ', 'reply': 'Replied: '}.get(row.kind, '')
    return {
        'name': preview(group_name, 48),
        'sender': preview(message.sender.name, 32) or 'Room member',
        'preview': preview(prefix + (text or 'Shared a message'), 100),
        'messageId': message.id,
        'groupId': message.group_id,
    }


def alert_data(row, room):
    from ..rooms.work_sources import resolve_source

    source = row.source
    kind = row.kind
    root = f"/dashboard/rooms/{room.token}"
    chat = chat_alert_data(row, room) if source["kind"] == "message" else None
    if chat:
        url = root + f"?view=chat&group={chat['groupId']}&message={chat['messageId']}"
    elif source["kind"] == "submissions":
        url = root + "?view=settings&section=submissions"
    elif source["kind"] == "resource":
        from ..models import Resource
        resource = db.session.get(Resource, source['id'])
        url = root + f"?view=library&resource={resource.id}" if resource and resource.room_id == room.id and (resource.author_id == row.user_id or resource.status == 'published') else root
    elif source["kind"] == "permission":
        url = root + "?view=settings&section=permissions"
    elif source["kind"] == "room":
        url = root
    elif source["kind"] == "meeting":
        url = root + "?view=meeting"
    else:
        original = resolve_source(room, source)
        url = original["url"] if original else root
        if original and original.get('isEvent'):
            kind = 'event_created' if kind == 'deadline_created' else 'event_reminder'
    return {**({"chat": chat} if chat else {}), "id": -row.id, "title": row.title, "kind": kind, "url": url,
            "roomName": room.room_name, "groupKey": f"{room.id}:{row.group_key}",
            "read": row.read_at is not None, "createdAt": row.created_at.isoformat() + "Z"}


def _eligible_recipients(room_id, actor_id, event_key):
    # The caller holds the room row lock, so duplicate queue entries are
    # prevented even if multiple requests try to notify for the same item.
    recipients = db.session.scalars(select(RoomMember.user_id)
        .outerjoin(RoomAlertSetting, (RoomAlertSetting.room_id == RoomMember.room_id)
                   & (RoomAlertSetting.user_id == RoomMember.user_id))
        .where(RoomMember.room_id == room_id, RoomMember.user_id != actor_id,
               RoomAlertSetting.user_id.is_(None))).all()
    if not recipients:
        return set()
    existing = set(db.session.scalars(select(RoomAlert.user_id).where(
        RoomAlert.room_id == room_id, RoomAlert.event_key == event_key)))
    return set(recipients) - existing


def _save_room_alerts(alerts):
    if not alerts:
        return set()
    db.session.add_all(alerts.values())
    db.session.flush()
    subscriptions = db.session.execute(select(PushSubscription.id, PushSubscription.user_id)
        .join(UserSettings, UserSettings.user_id == PushSubscription.user_id)
        .where(PushSubscription.user_id.in_(list(alerts)), UserSettings.notifications_enabled.is_(True),
               UserSettings.push_enabled.is_(True))).all()
    db.session.add_all(RoomPushDelivery(alert_id=alerts[uid].id,subscription_id=sid)
                       for sid, uid in subscriptions)
    return set(alerts)


def publication_alerts(room_id, actor_id, source_kind, item_id, title):
    kind = {'announcement': 'announcement', 'deadline': 'deadline_created'}[source_kind]
    key = f'published:{source_kind}:{item_id}'
    alerts = {
        user: RoomAlert(room_id=room_id, user_id=user, kind=kind, event_key=key,
            group_key=key, title=title[:150], source={'kind': source_kind, 'id': item_id})
        for user in _eligible_recipients(room_id, actor_id, key)
    }
    return _save_room_alerts(alerts)


def meeting_alerts(room, actor_id, code):
    key = f'meeting:{code}'
    return _save_room_alerts({
        user: RoomAlert(room_id=room.id, user_id=user, kind='meeting', event_key=key,
                       group_key=key, title='A room meeting has started',
                       source={'kind': 'meeting', 'id': code})
        for user in _eligible_recipients(room.id, actor_id, key)
    })


def message_alerts(message):
    """Queue one alert per eligible recipient, without calling the push provider."""
    if message.review_status != 'published' or message.deleted_at is not None:
        return set()
    key = f'message:{message.id}'
    recipients = _eligible_recipients(message.room_id, message.sender_id, key)
    if not recipients:
        return set()
    mentions = {entry["userId"] for entry in message.mentions or []}
    reply_to = message.reply_to.sender_id if message.reply_to else None
    sender = message.sender.name
    alerts = {}
    for user in recipients:
        kind = 'mention' if user in mentions else 'reply' if user == reply_to else 'message'
        text = {'mention':'mentioned you','reply':'replied to you','message':'sent a message'}[kind]
        alerts[user] = RoomAlert(room_id=message.room_id, user_id=user, kind=kind, event_key=key,
            group_key=f'chat:{message.group_id}', title=f'{sender} {text}'[:150],
            source={'kind':'message','id':message.id})
    return _save_room_alerts(alerts)
