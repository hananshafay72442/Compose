from datetime import datetime, timedelta, timezone

from flask import request
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError

from . import deadlines_bp
from ..extensions import db
from ..models.deadlines import RoomDeadline
from ..models.messaging import utc_now
from ..rooms.permissions import MODERATORS, RoomAccessError, require_room
from ..rooms.moderation_services import record_action


def deadline_data(row, user_id, role):
    return {
        'id': row.id, 'roomId': row.room_id, 'title': row.title,
        'description': row.description, 'dueAt': row.due_at.isoformat() + 'Z',
        'completed': row.completed_at is not None,
        'completedAt': row.completed_at.isoformat() + 'Z' if row.completed_at else None,
        'canEdit': row.creator_id == user_id or role in MODERATORS,
    }


def can_create(room, role):
    return room.archived_at is None and (room.event_creation_mode != 'admins' or role in MODERATORS)


def payload():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise RoomAccessError('Send a JSON object.')
    allowed = {'title', 'description', 'dueAt', 'completed'}
    if not data or set(data) - allowed:
        raise RoomAccessError('Send title, description, dueAt, or completed fields only.')
    return data


def validate(data, existing=None):
    values = {}
    for key, maximum, required in [('title', 150, True), ('description', 3000, False)]:
        if existing is not None and key not in data:
            continue
        value = data.get(key, '')
        if not isinstance(value, str) or len(value.strip()) > maximum or (required and not value.strip()):
            raise RoomAccessError(f'{key.capitalize()} must be {"1–" if required else "at most "}{maximum} characters.')
        values[key] = value.strip()
    if existing is None or 'dueAt' in data:
        try:
            raw = data.get('dueAt')
            if not isinstance(raw, str) or len(raw) > 40:
                raise ValueError()
            due = datetime.fromisoformat(raw.replace('Z', '+00:00'))
            if due.tzinfo is None or due.utcoffset() is None:
                raise ValueError()
            due = due.astimezone(timezone.utc).replace(tzinfo=None, microsecond=0)
        except (ValueError, TypeError, OverflowError):
            raise RoomAccessError('Choose a valid due date and time with a time zone.') from None
        # Existing overdue deadlines can still be edited or completed.
        if (existing is None or due != existing.due_at) and not utc_now() < due <= utc_now() + timedelta(days=366 * 5):
            raise RoomAccessError('Choose a future due date within five years.')
        values['due_at'] = due
    if 'completed' in data:
        if type(data['completed']) is not bool:
            raise RoomAccessError('Completed must be true or false.')
        values['completed_at'] = (existing.completed_at if existing and existing.completed_at else utc_now()) if data['completed'] else None
    return values


def editable(room_id, deadline_id, user_id, role):
    row = db.session.scalar(select(RoomDeadline).where(
        RoomDeadline.id == deadline_id, RoomDeadline.room_id == room_id))
    if row is None:
        raise RoomAccessError('Deadline not found.', 404)
    if row.creator_id != user_id and role not in MODERATORS:
        raise RoomAccessError('Only the creator or a room admin can change this deadline.', 403)
    return row


@deadlines_bp.errorhandler(RoomAccessError)
def access_error(error):
    db.session.rollback()
    return {'error': str(error)}, error.status


@deadlines_bp.errorhandler(SQLAlchemyError)
def database_error(error):
    db.session.rollback()
    return {'error': 'Could not access deadlines. Please try again.'}, 500


@deadlines_bp.after_request
def no_cache(response):
    response.headers['Cache-Control'] = 'private, no-store'
    return response


@deadlines_bp.get('')
def list_deadlines(room_id):
    room, member, role = require_room(room_id=room_id)
    completed = request.args.get('completed', 'false')
    try:
        limit = int(request.args.get('limit', 50))
        offset = int(request.args.get('offset', 0))
        if completed not in ('true', 'false') or not 1 <= limit <= 100 or not 0 <= offset <= 10000:
            raise ValueError()
    except ValueError:
        raise RoomAccessError('Invalid deadline page.') from None
    query = select(RoomDeadline).where(RoomDeadline.room_id == room.id)
    query = query.where(RoomDeadline.completed_at.is_not(None) if completed == 'true' else RoomDeadline.completed_at.is_(None))
    rows = db.session.scalars(query.order_by(RoomDeadline.due_at, RoomDeadline.id).offset(offset).limit(limit + 1)).all()
    return {'deadlines': [deadline_data(row, member.user_id, role) for row in rows[:limit]],
            'nextOffset': offset + limit if len(rows) > limit else None, 'canCreate': can_create(room, role)}


@deadlines_bp.post('')
def create_deadline(room_id):
    room, member, role = require_room(room_id=room_id)
    if not can_create(room, role):
        raise RoomAccessError('Only room admins can create deadlines here.', 403)
    row = RoomDeadline(room_id=room.id, creator_id=member.user_id, **validate(payload()))
    db.session.add(row)
    db.session.flush()
    record_action(room.id, member.user_id, 'deadline.create', 'deadline', row.id, 'Deadline created.')
    db.session.commit()
    return deadline_data(row, member.user_id, role), 201


@deadlines_bp.get('/<int:deadline_id>')
def get_deadline(room_id, deadline_id):
    room, member, role = require_room(room_id=room_id)
    row = db.session.get(RoomDeadline, deadline_id) if 0 < deadline_id <= 2147483647 else None
    if row is None or row.room_id != room.id:
        raise RoomAccessError("Deadline not found.", 404)
    return deadline_data(row, member.user_id, role)


@deadlines_bp.patch('/<int:deadline_id>')
def update_deadline(room_id, deadline_id):
    room, member, role = require_room(room_id=room_id)
    row = editable(room.id, deadline_id, member.user_id, role)
    for key, value in validate(payload(), row).items():
        setattr(row, key, value)
    record_action(room.id, member.user_id, 'deadline.edit', 'deadline', row.id, 'Deadline updated.')
    db.session.commit()
    return deadline_data(row, member.user_id, role)


@deadlines_bp.delete('/<int:deadline_id>')
def delete_deadline(room_id, deadline_id):
    room, member, role = require_room(room_id=room_id)
    db.session.delete(editable(room.id, deadline_id, member.user_id, role))
    db.session.commit()
    return {'ok': True}
