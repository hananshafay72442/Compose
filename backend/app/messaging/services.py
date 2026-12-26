import re
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import selectinload

from ..extensions import db
from ..models.messaging import MessageAttachment, RoomMessage
from ..models import RoomMember, User
from ..rooms.permissions import RoomAccessError as MessagingError, require_group
from ..notifications.room_alerts import invalidate, message_alerts

def validate_body(body, *, optional=False):
    if optional and body is None:
        return None
    if not isinstance(body, str) or (not body.strip() and not optional):
        raise MessagingError("Enter a message.")
    if len(body.strip()) > 2000:
        raise MessagingError("Messages can be at most 2000 characters.")
    return body.strip() or None


def published_messages(room_id, group_id):
    return select(RoomMessage).where(RoomMessage.room_id == room_id, RoomMessage.group_id == group_id,
                                     RoomMessage.deleted_at.is_(None), RoomMessage.review_status == "published")


def message_query(room_id, group_id):
    return published_messages(room_id, group_id).options(
        selectinload(RoomMessage.attachment).load_only(
            MessageAttachment.id, MessageAttachment.message_id, MessageAttachment.original_name,
            MessageAttachment.size_bytes, MessageAttachment.mime_type),
        selectinload(RoomMessage.sender).load_only(User.name, User.avatar),
        selectinload(RoomMessage.reactions),
        selectinload(RoomMessage.reply_to).selectinload(RoomMessage.sender).load_only(User.name),
        selectinload(RoomMessage.reply_to).selectinload(RoomMessage.attachment).load_only(
            MessageAttachment.message_id, MessageAttachment.original_name),
    )


def message_context(room_id, group_id, body, reply_to_id=None, mention_ids=None):
    if reply_to_id is not None:
        if type(reply_to_id) is not int or not 0 < reply_to_id <= 2147483647:
            raise MessagingError('Choose a valid message to reply to.')
        original = db.session.scalar(published_messages(room_id, group_id)
                                     .with_only_columns(RoomMessage.id).where(RoomMessage.id == reply_to_id))
        if original is None:
            raise MessagingError('The message you are replying to is no longer available in this group.', 404)
    mention_ids = [] if mention_ids is None else mention_ids
    if (not isinstance(mention_ids, list) or len(mention_ids) > 20 or
            any(type(value) is not int or not 0 < value <= 2147483647 for value in mention_ids) or
            len(set(mention_ids)) != len(mention_ids)):
        raise MessagingError('Choose up to 20 room members to tag.')
    users = db.session.execute(select(User.id, User.name).join(RoomMember, RoomMember.user_id == User.id)
        .where(RoomMember.room_id == room_id, User.id.in_(mention_ids))).all() if mention_ids else []
    names = {user.id: user.name for user in users}
    if set(names) != set(mention_ids):
        raise MessagingError('You can only tag members of this room.')
    mentions = []
    for user_id in mention_ids:
        pattern = r'(?:^|[\s*_~])@' + re.escape(names[user_id]) + r'(?=$|[\s.,!?;:()\[\]{}*_~])'
        if not re.search(pattern, body or '', re.IGNORECASE):
            raise MessagingError('A selected tag no longer matches the message. Select that member again.')
        mentions.append({'userId': user_id, 'name': names[user_id]})
    return {'reply_to_id': reply_to_id, 'mentions': mentions}


def message_client_id(value):
    try:
        return str(UUID(value))
    except (ValueError, AttributeError, TypeError):
        raise MessagingError("Invalid message identifier.") from None


def stage_text(room_id, group_id, user_id, body, client_id, context, question=False, created_at=None, forwarded=False):
    message = RoomMessage(room_id=room_id, group_id=group_id, sender_id=user_id, created_at=created_at,
                          kind="text", body=body, client_id=client_id, is_question=question, forwarded=forwarded, **context)
    db.session.add(message)
    db.session.flush()
    return message, message_alerts(message)


def save_text(room_id, group_id, user_id, body, client_id, reply_to_id=None, mention_ids=None, question=False, forwarded=False):
    body = validate_body(body)
    client_id = message_client_id(client_id)
    existing = db.session.scalar(message_query(room_id, group_id).where(
        RoomMessage.sender_id == user_id, RoomMessage.client_id == client_id))
    if existing is not None:
        return existing.to_dict()
    context = message_context(room_id, group_id, body, reply_to_id, mention_ids)
    try:
        message, recipients = stage_text(room_id, group_id, user_id, body, client_id, context, question, forwarded=forwarded)
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        message = db.session.scalar(message_query(room_id, group_id).where(
            RoomMessage.sender_id == user_id, RoomMessage.client_id == client_id))
        if message is None:
            raise MessagingError("This message could not be sent. It may have been deleted.", 409)
        recipients = ()
    invalidate(recipients)
    return message.to_dict()


