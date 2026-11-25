from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from ..extensions import db, socketio
from ..models import Room, RoomAlert, RoomAlertSetting, RoomDeadline, RoomMember, RoomTask, PushSubscription, UserSettings, RoomPushDelivery
from ..models.messaging import utc_now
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
    minutes = deadline_reminder_minutes(db.session.get(UserSettings, user))
    for model, kind, lead in ((RoomDeadline, "deadline", minutes), (RoomTask, "task", 1440)):
        if not lead:
            continue
        query = select(model).join(Room, model.room_id == Room.id).join(RoomMember,
            (RoomMember.room_id == Room.id) & (RoomMember.user_id == user))
        query = query.where(Room.archived_at.is_(None), model.due_at > now,
                            model.due_at <= now + timedelta(minutes=lead))
        query = query.where(RoomDeadline.completed_at.is_(None)) if kind == "deadline" else query.where(
            RoomTask.assignee_id == user, RoomTask.status != "completed")
        for row in db.session.scalars(query):
            key = f"due:{kind}:{row.id}:{row.due_at.isoformat()}"
            if not db.session.scalar(select(RoomAlert.id).where(
                    RoomAlert.room_id == row.room_id, RoomAlert.user_id == user, RoomAlert.event_key == key)):
                enqueue(row.room_id, user, key, "due", f"{kind}:{row.id}", row.title,
                        {"kind": kind, "id": row.id})
    db.session.commit()


def room_alert_query(user):
    return select(RoomAlert, Room).join(Room, Room.id == RoomAlert.room_id).join(
        RoomMember, (RoomMember.room_id == Room.id) & (RoomMember.user_id == user)
    ).outerjoin(RoomAlertSetting, (RoomAlertSetting.room_id == Room.id) & (RoomAlertSetting.user_id == user)
    ).where(RoomAlert.user_id == user, RoomAlertSetting.user_id.is_(None))


def alert_data(row, room):
    from ..rooms.work_sources import resolve_source

    source = row.source
    root = f"/dashboard/rooms/{room.token}"
    if source["kind"] == "submissions":
        url = root + "?view=settings&section=submissions"
    elif source["kind"] == "resource":
        from ..models import Resource
        resource = db.session.get(Resource, source['id'])
        url = root + f"?view=library&resource={resource.id}" if resource and resource.room_id == room.id and (resource.author_id == row.user_id or resource.status == 'published') else root
    elif source["kind"] == "room":
        url = root
    else:
        original = resolve_source(room, source)
        url = original["url"] if original else root
    return {"id": -row.id, "title": row.title, "kind": row.kind, "url": url,
            "roomName": room.room_name, "groupKey": f"{room.id}:{row.group_key}",
            "read": row.read_at is not None, "createdAt": row.created_at.isoformat() + "Z"}


def message_alerts(message):
    recipients = {entry["userId"]: "mention" for entry in message.mentions or []}
    if message.reply_to:
        recipients.setdefault(message.reply_to.sender_id, "reply")
    recipients.pop(message.sender_id, None)
    changed = set()
    for user, kind in recipients.items():
        if (db.session.get(RoomMember, (message.room_id, user)) and
                enqueue(message.room_id, user, f"message:{message.id}", kind, f"chat:{message.group_id}",
                        f"{message.sender.name} {'mentioned you' if kind == 'mention' else 'replied to you'}",
                        {"kind": "message", "id": message.id})):
            changed.add(user)
    return changed
