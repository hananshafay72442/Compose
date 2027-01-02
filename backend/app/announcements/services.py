from datetime import timezone

from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError

from ..extensions import db
from ..models.announcements import Announcements
from ..notifications.room_alerts import invalidate, publication_alerts
from ..rooms.moderation_services import record_action


def announcement_data(record, user_id, role):
    created = record.created_at
    if created is not None:
        if created.tzinfo is None:
            created = created.replace(tzinfo=timezone.utc)
        created = created.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
    return {
        "id": record.id,
        "title": record.title,
        "announcement": record.announcement,
        "createdAt": created,
        "pinned": record.pinned_at is not None,
        "canPin": record.creator_id == user_id or role in ("owner", "admin"),
        "canDelete": record.creator_id == user_id or role in ("owner", "admin"),
    }


def stage_announcement(title, announcement, room_id, creator_id, *, automatic=False):
    """Add a post and its alerts to the caller's transaction under the room lock."""
    record = Announcements(title=title, announcement=announcement,
                           room_id=room_id, creator_id=creator_id)
    db.session.add(record)
    db.session.flush()
    reason = 'Moellim upload announced automatically.' if automatic else 'Announcement published.'
    record_action(room_id, creator_id, 'announcement.create', 'announcement', record.id, reason)
    recipients = publication_alerts(room_id, creator_id, 'announcement', record.id, record.title)
    return record, recipients


def create_announcement(title, announcement, room_id, creator_id):
    if not isinstance(title, str) or not isinstance(announcement, str):
        return {"error": "Title and announcement must be text."}, 400
    title, announcement = title.strip(), announcement.strip()
    if not title:
        return {"error": "Title is required."}, 400
    if len(title) > 150:
        return {"error": "Title must be 150 characters or fewer."}, 400
    if not announcement:
        return {"error": "Announcement is required."}, 400
    if len(announcement) > 10000:
        return {"error": "Announcement must be 10,000 characters or fewer."}, 400
    try:
        record, recipients = stage_announcement(title, announcement, room_id, creator_id)
        db.session.commit()
    except SQLAlchemyError:
        db.session.rollback()
        raise
    invalidate(recipients)
    return announcement_data(record, creator_id, "member"), 201


def get_announcements(room_id, user_id, role):
    records = db.session.scalars(
        select(Announcements)
        .where(Announcements.room_id == room_id)
        .order_by(Announcements.pinned_at.desc(), Announcements.id.desc())
    ).all()
    return {"announcements": [announcement_data(record, user_id, role) for record in records]}


def delete_announcement(room_id, announcement_id, user_id, role):
    record = db.session.scalar(select(Announcements).where(
        Announcements.id == announcement_id,
        Announcements.room_id == room_id,
    ))
    if record is None:
        return {"error": "Announcement not found."}, 404
    if record.creator_id != user_id and role not in ("owner", "admin"):
        return {"error": "You cannot delete this announcement."}, 403
    if record.creator_id != user_id:
        record_action(room_id, user_id, "announcement.remove", "announcement", announcement_id,
                      "Removed by a room moderator.")
    db.session.delete(record)
    try:
        db.session.commit()
    except SQLAlchemyError:
        db.session.rollback()
        raise
    return {"ok": True}, 200
