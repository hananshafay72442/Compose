from sqlalchemy import func, select

from ..extensions import db
from ..models import MessageAttachment, RoomAccessRequest, RoomAudit, RoomMessage, ResourceFile
from .permissions import RoomAccessError

MEBIBYTE = 1024 * 1024


def reason_text(data, fallback=None):
    reason = data.get("reason", fallback)
    if not isinstance(reason, str) or not 1 <= len(reason.strip()) <= 500:
        raise RoomAccessError("Enter a reason of up to 500 characters.")
    return reason.strip()


def record_action(room_id, actor_id, action, target_type, target_id, reason):
    db.session.add(RoomAudit(room_id=room_id, actor_id=actor_id, action=action,
                            target_type=target_type, target_id=target_id, reason=reason))


def access_request(room_id, user_id):
    return db.session.scalar(select(RoomAccessRequest).where(
        RoomAccessRequest.room_id == room_id, RoomAccessRequest.user_id == user_id).with_for_update())


def storage_used(room_id):
    # Lock matching rows on writes so a waiting transaction reads the latest usage.
    return sum(db.session.scalars(select(ResourceFile.size_bytes).where(ResourceFile.room_id == room_id).with_for_update())) + sum(db.session.scalars(
        select(MessageAttachment.size_bytes).join(RoomMessage).where(
            RoomMessage.room_id == room_id, RoomMessage.deleted_at.is_(None),
            RoomMessage.review_status.in_(("published", "pending"))
        ).with_for_update()
    ))


def storage_total(room_id):
    return db.session.scalar(select(func.coalesce(func.sum(ResourceFile.size_bytes), 0)).where(ResourceFile.room_id == room_id)) + db.session.scalar(select(func.coalesce(func.sum(MessageAttachment.size_bytes), 0))
        .join(RoomMessage).where(RoomMessage.room_id == room_id, RoomMessage.deleted_at.is_(None),
            RoomMessage.review_status.in_(("published", "pending"))))
