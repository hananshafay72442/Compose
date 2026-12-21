from datetime import timedelta

from sqlalchemy import and_, func, or_, select, tuple_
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


def generate_deadline_alerts(user=None, now=None):
    """Generate reminders for all eligible members or for a single inbox."""
    from ..account import REMINDER_MINUTES
    from ..models.deadlines import active_for
    from ..moellim.sharing import without_personal_copies
    from .deadline_schedule import stages, window

    now = now or utc_now()
    lead = func.coalesce(UserSettings.deadline_reminder_minutes, DEFAULT_DEADLINE_REMINDER_MINUTES)

    def recipients(model):
        query = (select(model, RoomMember.user_id, UserSettings)
                 .join(Room, model.room_id == Room.id)
                 .join(RoomMember, RoomMember.room_id == Room.id)
                 .outerjoin(UserSettings, UserSettings.user_id == RoomMember.user_id)
                 .outerjoin(RoomAlertSetting, and_(RoomAlertSetting.room_id == Room.id,
                                                  RoomAlertSetting.user_id == RoomMember.user_id))
                 .where(Room.archived_at.is_(None), RoomAlertSetting.user_id.is_(None)))
        return query if user is None else query.where(RoomMember.user_id == user)

    timed = and_(RoomDeadline.due_at > now, or_(
        *(and_(lead == minutes, RoomDeadline.due_at <= now + timedelta(minutes=minutes))
          for minutes in sorted(REMINDER_MINUTES)),
        and_(func.coalesce(UserSettings.deadline_fifteen_enabled, True),
             RoomDeadline.due_at <= now + timedelta(minutes=15))))
    reached = and_(func.coalesce(UserSettings.deadline_due_enabled, True), or_(
        and_(RoomDeadline.due_date.is_(None), RoomDeadline.due_at <= now,
             RoomDeadline.due_at > now - timedelta(days=1)),
        and_(RoomDeadline.due_date.is_not(None), RoomDeadline.due_at > now,
             RoomDeadline.due_at < now + timedelta(days=2))))
    deadlines = recipients(RoomDeadline).where(
        RoomDeadline.due_at > now - timedelta(days=1),
        RoomDeadline.due_at <= now + timedelta(minutes=max(REMINDER_MINUTES)),
        RoomDeadline.due_at >= RoomMember.joined_at,
        active_for(RoomMember.user_id, now),
        or_(and_(RoomDeadline.due_date.is_(None), timed), reached),
    )
    deadlines = without_personal_copies(deadlines, RoomMember.user_id)
    tasks = recipients(RoomTask).where(
        RoomTask.assignee_id == RoomMember.user_id, RoomTask.status != 'completed',
        RoomTask.due_at > now, RoomTask.due_at <= now + timedelta(days=1))

    candidates = {}
    for query, kind in ((deadlines, 'deadline'), (tasks, 'task')):
        for row, uid, settings in db.session.execute(query):
            notices = stages(settings) if kind == 'deadline' else [('due', 1440)]
            for notice, _ in notices:
                if kind == 'deadline':
                    timing = window(notice, row.due_at, settings, due_date=row.due_date,
                                    due_timezone=row.due_timezone)
                    if timing is None or not timing[0] <= now < timing[1]:
                        continue
                key = f"{notice}:{kind}:{row.id}:{row.due_at.isoformat()}"
                candidates[uid, row.room_id, key] = (row, notice, kind)

    identities = list(candidates)
    alert_key = tuple_(RoomAlert.user_id, RoomAlert.room_id, RoomAlert.event_key)
    for start in range(0, len(identities), 500):
        batch = identities[start:start + 500]
        existing = set(db.session.execute(
            select(RoomAlert.user_id, RoomAlert.room_id, RoomAlert.event_key)
            .where(alert_key.in_(batch))))
        for uid, room_id, key in batch:
            if (uid, room_id, key) in existing:
                continue
            row, notice, kind = candidates[uid, room_id, key]
            enqueue(room_id, uid, key, notice, f"{kind}:{row.id}", row.title,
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


def chat_alert_query():
    return (select(RoomMessage, RoomGroup.name)
            .join(RoomGroup, RoomGroup.id == RoomMessage.group_id)
            .options(joinedload(RoomMessage.sender), joinedload(RoomMessage.attachment))
            .where(RoomGroup.room_id == RoomMessage.room_id,
                   RoomMessage.deleted_at.is_(None), RoomMessage.review_status == 'published'))


def chat_alert_messages(rows):
    identities = {(room.id, row.source.get('id')) for row, room in rows
                  if row.source['kind'] == 'message'}
    if not identities:
        return {}
    query = chat_alert_query().where(tuple_(RoomMessage.room_id, RoomMessage.id).in_(identities))
    return {(message.room_id, message.id): (message, name)
            for message, name in db.session.execute(query)}


def chat_alert_data(row, room, messages=None):
    from ..rooms.work_sources import resolve_source

    message_id = row.source.get('id')
    if messages is None:
        result = db.session.execute(chat_alert_query().where(
            RoomMessage.id == message_id, RoomMessage.room_id == room.id)).one_or_none()
    else:
        result = messages.get((room.id, message_id))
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


def alert_data(row, room, *, chat_messages=None):
    from ..rooms.work_sources import resolve_source

    source = row.source
    kind = row.kind
    root = f"/dashboard/rooms/{room.token}"
    chat = chat_alert_data(row, room, chat_messages) if source["kind"] == "message" else None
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
