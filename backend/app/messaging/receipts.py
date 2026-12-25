"""Message receipts are private to the sender. History carries only a flag."""
from collections import defaultdict

from sqlalchemy import and_, case, select
from sqlalchemy.dialects import mysql, sqlite

from ..extensions import db, socketio
from ..models import RoomMember, User
from ..models.messaging import MessageReceipt, RoomMessage, utc_now
from .services import MessagingError, published_messages


def current_readers(room_id):
    return (select(MessageReceipt.user_id).join(RoomMember, and_(
        RoomMember.room_id == room_id, RoomMember.user_id == MessageReceipt.user_id)))


def history_receipt(room_id, user_id):
    # Both probes use the receipt primary key. Never load reader rosters in history.
    outgoing = current_readers(room_id).where(MessageReceipt.message_id == RoomMessage.id)
    incoming = select(MessageReceipt.message_id).where(
        MessageReceipt.message_id == RoomMessage.id, MessageReceipt.user_id == user_id)
    return case((RoomMessage.sender_id == user_id, outgoing.exists()), else_=incoming.exists())


def record_views(room_id, group_id, user_id, ids):
    if (not isinstance(ids, list) or not 1 <= len(ids) <= 50 or
            any(type(mid) is not int or not 0 < mid <= 2147483647 for mid in ids)):
        raise MessagingError('Choose up to 50 messages.')

    # Ignore stale, hidden and out-of-group IDs without revealing whether they exist.
    query = (published_messages(room_id, group_id)
             .join(RoomMember, and_(RoomMember.room_id == room_id, RoomMember.user_id == RoomMessage.sender_id))
             .outerjoin(MessageReceipt, and_(MessageReceipt.message_id == RoomMessage.id,
                                             MessageReceipt.user_id == user_id))
             .where(RoomMessage.id.in_(ids), RoomMessage.sender_id != user_id, MessageReceipt.message_id.is_(None))
             .with_only_columns(RoomMessage.id, RoomMessage.sender_id).order_by(RoomMessage.id))
    rows = db.session.execute(query).all()
    if not rows:
        return

    now = utc_now()
    values = [dict(message_id=mid, user_id=user_id, seen_at=now) for mid, _ in rows]
    # Two devices can see the same message concurrently. Keep the first timestamp.
    if db.engine.dialect.name == 'sqlite':
        statement = sqlite.insert(MessageReceipt).values(values).on_conflict_do_nothing()
    else:
        statement = mysql.insert(MessageReceipt).values(values).on_duplicate_key_update(seen_at=MessageReceipt.seen_at)
    db.session.execute(statement)
    db.session.commit()

    # Only the sender needs a tick update. No identities or times go over sockets.
    by_sender = defaultdict(list)
    for mid, sender in rows:
        by_sender[sender].append(mid)
    for sender, message_ids in by_sender.items():
        socketio.emit('msg:seen', {'roomId': room_id, 'groupId': group_id, 'messageIds': message_ids},
                      to=f'user:{sender}')


def seen_by(room_id, group_id, user_id, message_id):
    message = (published_messages(room_id, group_id).where(RoomMessage.id == message_id)
               .with_only_columns(RoomMessage.sender_id))
    sender = db.session.scalar(message) if 0 < message_id <= 2147483647 else None
    if sender is None:
        raise MessagingError('Message not found.', 404)
    if sender != user_id:
        raise MessagingError('Only the sender can see who read this message.', 403)

    people = (current_readers(room_id).join(User, User.id == MessageReceipt.user_id)
              .where(MessageReceipt.message_id == message_id)
              .add_columns(User.name, User.avatar, MessageReceipt.seen_at)
              .order_by(MessageReceipt.seen_at.desc(), User.name, User.id))
    return [{'userId': uid, 'name': name, 'avatar': avatar, 'seenAt': seen_at.isoformat() + 'Z'}
            for uid, name, avatar, seen_at in db.session.execute(people)]
