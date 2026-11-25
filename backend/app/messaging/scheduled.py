from datetime import datetime, timedelta, timezone

from flask import request
from sqlalchemy import func, select

from . import messaging_bp
from .events import changed
from .services import MessagingError, message_client_id, message_context, stage_text, validate_body
from ..extensions import db
from ..models import Room, RoomGroup, RoomMember, RoomMessage
from ..models.messaging import ScheduledMessage, utc_now
from ..notifications.room_alerts import invalidate
from ..rooms.permissions import check_group_write, require_group

ROOT = '/rooms/<int:room_id>/groups/<int:group_id>/scheduled-messages'


def scheduled_data(row):
    return {'id': row.id, 'body': row.body, 'sendAt': row.send_at.isoformat() + 'Z', 'failure': row.failure}


@messaging_bp.get(ROOT)
def list_scheduled(room_id, group_id):
    _, member, _, _ = require_group(room_id, group_id)
    query = select(ScheduledMessage).where(ScheduledMessage.group_id == group_id,
        ScheduledMessage.sender_id == member.user_id).order_by(ScheduledMessage.send_at, ScheduledMessage.id)
    return {'messages': [scheduled_data(row) for row in db.session.scalars(query)]}


@messaging_bp.post(ROOT)
def create_scheduled(room_id, group_id):
    _, member, _, _ = require_group(room_id, group_id, writing=True)
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise MessagingError('Send a JSON object.')
    body = validate_body(data.get('body'))
    client_id = message_client_id(data.get('clientId'))
    sender = member.user_id
    pending = select(ScheduledMessage).where(ScheduledMessage.group_id == group_id, ScheduledMessage.sender_id == sender)
    existing = db.session.scalar(pending.where(ScheduledMessage.client_id == client_id))
    if existing:
        return scheduled_data(existing), 200
    now = utc_now()
    try:
        raw = data.get('sendAt')
        if not isinstance(raw, str) or len(raw) > 40:
            raise ValueError()
        chosen = datetime.fromisoformat(raw.replace('Z', '+00:00'))
        if chosen.utcoffset() is None:
            raise ValueError()
        send_at = chosen.astimezone(timezone.utc).replace(tzinfo=None)
        if not now < send_at <= now + timedelta(days=30):
            raise ValueError()
    except (ValueError, OverflowError):
        raise MessagingError('Choose a future time within 30 days.') from None
    if db.session.scalar(select(func.count()).select_from(pending.subquery())) >= 25:
        raise MessagingError('Remove a scheduled message before adding another in this group.', 409)
    context = message_context(room_id, group_id, body, data.get('replyToId'), data.get('mentionIds'))
    row = ScheduledMessage(group_id=group_id, sender_id=sender, client_id=client_id, body=body,
                           send_at=send_at, reply_to_id=context['reply_to_id'],
                           mention_ids=[item['userId'] for item in context['mentions']])
    db.session.add(row)
    db.session.commit()
    return scheduled_data(row), 201


@messaging_bp.delete(ROOT + '/<int:scheduled_id>')
def cancel_scheduled(room_id, group_id, scheduled_id):
    _, member, _, _ = require_group(room_id, group_id, allow_archived=True)
    row = db.session.get(ScheduledMessage, scheduled_id) if 0 < scheduled_id <= 2147483647 else None
    if row is None or row.group_id != group_id or row.sender_id != member.user_id:
        raise MessagingError('This scheduled message is no longer in your queue.', 404)
    db.session.delete(row)
    db.session.commit()
    return {'ok': True}


def dispatch_scheduled(now=None):
    now = now or utc_now()
    due = db.session.execute(select(ScheduledMessage.id, RoomGroup.room_id).join(
        RoomGroup, RoomGroup.id == ScheduledMessage.group_id).where(
        ScheduledMessage.send_at <= now, ScheduledMessage.failure.is_(None)
    ).order_by(ScheduledMessage.send_at, ScheduledMessage.id).limit(50)).all()
    # Match other writes: hold the room lock before touching rows under it.
    db.session.commit()
    sent = 0
    for item_id, room_id in due:
        room = db.session.get(Room, room_id, with_for_update=True, populate_existing=True)
        row = db.session.get(ScheduledMessage, item_id, with_for_update=True, populate_existing=True) if room else None
        if not row or row.failure or row.send_at > now:
            db.session.rollback()
            continue
        group_id, user_id = row.group_id, row.sender_id
        group = db.session.get(RoomGroup, group_id)
        member = db.session.get(RoomMember, (room_id, user_id))
        try:
            if not group or not member:
                raise MessagingError('You no longer have access to this group.')
            role = 'owner' if user_id == room.owner_id else member.role
            check_group_write(room, group, member, role)
            context = message_context(room_id, group_id, row.body, row.reply_to_id, row.mention_ids)
        except MessagingError as error:
            row.failure = str(error)
            db.session.commit()
            continue
        existing = db.session.scalar(select(RoomMessage.id).where(
            RoomMessage.group_id == group_id, RoomMessage.sender_id == user_id, RoomMessage.client_id == row.client_id))
        recipients = ()
        if existing is None:
            _, recipients = stage_text(room_id, group_id, user_id, row.body, row.client_id, context, created_at=now)
            sent += 1
        db.session.delete(row)
        db.session.commit()
        invalidate(recipients)
        changed(room_id, group_id)
    return sent
