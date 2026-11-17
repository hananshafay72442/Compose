from uuid import UUID

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import selectinload

from ..extensions import db
from ..models.messaging import RoomMessage
from ..rooms.permissions import RoomAccessError as MessagingError, require_group

def validate_body(body, *, optional=False):
    if optional and body is None:
        return None
    if not isinstance(body, str) or (not body.strip() and not optional):
        raise MessagingError("Enter a message.")
    if len(body.strip()) > 2000:
        raise MessagingError("Messages can be at most 2000 characters.")
    return body.strip() or None


def message_query(room_id, group_id):
    return select(RoomMessage).options(
        selectinload(RoomMessage.attachment), selectinload(RoomMessage.sender)
    ).where(RoomMessage.room_id == room_id, RoomMessage.group_id == group_id,
            RoomMessage.deleted_at.is_(None))


def save_text(room_id, group_id, user_id, body, client_id):
    body = validate_body(body)
    try:
        client_id = str(UUID(client_id))
    except (ValueError, AttributeError, TypeError):
        raise MessagingError("Invalid message identifier.") from None
    message = RoomMessage(room_id=room_id, group_id=group_id, sender_id=user_id,
                          kind="text", body=body, client_id=client_id)
    db.session.add(message)
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        message = db.session.scalar(message_query(room_id, group_id).where(
            RoomMessage.sender_id == user_id, RoomMessage.client_id == client_id))
        if message is None:
            raise MessagingError("This message could not be sent. It may have been deleted.", 409)
    return message.to_dict()
