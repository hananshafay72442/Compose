from datetime import date, datetime, timedelta, timezone

from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from flask import request
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError

from . import deadlines_bp
from ..extensions import db
from ..models.deadlines import RoomDeadline, DeadlineCompletion, active_for, due_since_join
from ..models.messaging import utc_now
from ..notifications.room_alerts import invalidate, publication_alerts
from ..rooms.permissions import MODERATORS, RoomAccessError, require_room
from ..rooms.permission_policy import room_permission
from ..rooms.moderation_services import record_action


def load_completions(rows, user_id):
    ids = [row.id for row in rows]
    done = dict(db.session.execute(select(DeadlineCompletion.deadline_id, DeadlineCompletion.completed_at).where(
        DeadlineCompletion.user_id == user_id, DeadlineCompletion.deadline_id.in_(ids))).all()) if ids else {}
    from ..moellim.sharing import matching_deadline, university_completions
    done.update(university_completions(ids, user_id))
    from ..moellim.models import MoodleActivity, UniversityRoomDeadline
    submitted = set(db.session.scalars(select(UniversityRoomDeadline.deadline_id)
        .join(MoodleActivity, matching_deadline())
        .where(UniversityRoomDeadline.deadline_id.in_(ids), MoodleActivity.user_id == user_id,
               MoodleActivity.submitted_at.is_not(None)))) if ids else set()
    for row in rows:
        row._university_submitted = row.id in submitted
        row._completion_status = (user_id, done.get(row.id))


def deadline_data(row, user_id, role):
    cached = getattr(row, '_completion_status', None)
    if cached and cached[0] == user_id:
        personal = cached[1]
    else:
        progress = db.session.get(DeadlineCompletion, (row.id, user_id))
        from ..moellim.sharing import university_completions, matching_activity
        remote = matching_activity(row.id, user_id)
        row._university_submitted = bool(remote and remote.submitted_at)
        personal = university_completions([row.id], user_id).get(row.id) or (progress.completed_at if progress else None)
    import re
    from urllib.parse import urlsplit
    links = re.findall(r'https?://[^\s<>]+', row.description or '')
    url = None
    for candidate in links:
        try:
            parsed = urlsplit(candidate)
            if parsed.scheme in ('https', 'http') and parsed.hostname:
                url = candidate
                break
        except ValueError:
            continue
    completed_at = row.completed_at or personal
    return {
        'canComplete': row.completed_at is None and not getattr(row, '_university_submitted', False), 'url': url,
        'id': row.id, 'roomId': row.room_id, 'title': row.title, 'isEvent': row.is_event,
        'description': row.description, 'dueDate': row.due_date.isoformat() if row.due_date else None,
        'dueTimezone': row.due_timezone, 'dueAt': row.due_at.isoformat() + 'Z',
        'completed': completed_at is not None, 'roomCompleted': row.completed_at is not None,
        'completedAt': completed_at.isoformat() + 'Z' if completed_at else None,
        'canEdit': row.creator_id == user_id or role in MODERATORS,
    }


def can_create(room, role, member=None):
    return room.archived_at is None and room_permission(room, role, 'create_events', member=member)


def payload():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise RoomAccessError('Send a JSON object.')
    allowed = {'title', 'description', 'dueAt', 'dueDate', 'dueTimezone', 'completed', 'isEvent'}
    if not data or set(data) - allowed:
        raise RoomAccessError('Send valid deadline fields only.')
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
    if data.get('dueDate') is not None:
        try:
            raw_date = data['dueDate']
            if not isinstance(raw_date, str) or len(raw_date) != 10:
                raise ValueError()
            day = date.fromisoformat(raw_date)
            zone_name = data.get('dueTimezone', 'UTC')
            if not isinstance(zone_name, str) or len(zone_name) > 64:
                raise ValueError()
            zone = ZoneInfo(zone_name)
            due = datetime.combine(day + timedelta(days=1), datetime.min.time(), zone).astimezone(timezone.utc).replace(tzinfo=None) - timedelta(seconds=1)
            if not utc_now() < due <= utc_now() + timedelta(days=366 * 5):
                raise ValueError()
        except (ValueError, TypeError, OverflowError, ZoneInfoNotFoundError):
            raise RoomAccessError('Choose a valid future date and time zone.') from None
        if data.get('dueAt') is not None:
            raise RoomAccessError('Choose a date or a date and time, not both.')
        values.update(due_at=due, due_date=day, due_timezone=zone_name)
    elif existing is None or 'dueAt' in data:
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
        values.update(due_at=due, due_date=None, due_timezone=None)
    if 'isEvent' in data:
        if type(data['isEvent']) is not bool:
            raise RoomAccessError('Event must be true or false.')
        values['is_event'] = data['isEvent']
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
    from ..moellim.sharing import room_deadlines_for
    query = room_deadlines_for(member.user_id, room.id)
    active = active_for(member.user_id, utc_now())
    query = query.where(~active if completed == 'true' else active)
    rows = db.session.scalars(query.order_by(RoomDeadline.due_at, RoomDeadline.id).offset(offset).limit(limit + 1)).all()
    load_completions(rows, member.user_id)
    return {'deadlines': [deadline_data(row, member.user_id, role) for row in rows[:limit]],
            'nextOffset': offset + limit if len(rows) > limit else None, 'canCreate': can_create(room, role, member=member)}


@deadlines_bp.post('')
def create_deadline(room_id):
    room, member, role = require_room(room_id=room_id)
    if not can_create(room, role, member=member):
        raise RoomAccessError('Only room admins can create deadlines here.', 403)
    row = RoomDeadline(room_id=room.id, creator_id=member.user_id, **validate(payload()))
    db.session.add(row)
    db.session.flush()
    record_action(room.id, member.user_id, 'deadline.create', 'deadline', row.id, 'Deadline created.')
    recipients = publication_alerts(room.id, member.user_id, 'deadline', row.id, row.title)
    db.session.commit()
    invalidate(recipients)
    return deadline_data(row, member.user_id, role), 201


@deadlines_bp.get('/<int:deadline_id>')
def get_deadline(room_id, deadline_id):
    room, member, role = require_room(room_id=room_id)
    row = db.session.get(RoomDeadline, deadline_id) if 0 < deadline_id <= 2147483647 else None
    if row is None or row.room_id != room.id or not due_since_join(row, member):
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


@deadlines_bp.put('/<int:deadline_id>/completion')
def complete_personal(room_id, deadline_id):
    room, member, role = require_room(room_id=room_id)
    deadline = db.session.get(RoomDeadline, deadline_id)
    if not deadline or deadline.room_id != room.id or not due_since_join(deadline, member):
        raise RoomAccessError('Deadline not found.', 404)
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or type(data.get('completed')) is not bool:
        raise RoomAccessError('Completed must be true or false.')
    from ..moellim.sharing import matching_activity
    activity = matching_activity(deadline.id, member.user_id)
    if activity:
        if not data['completed'] and activity.submitted_at:
            raise RoomAccessError('This assignment is submitted on your university platform.', 409)
        activity.completed_at = (activity.completed_at or utc_now()) if data['completed'] else None
        if not data['completed']:
            from ..moellim.sharing import clear_linked_completions
            clear_linked_completions(activity, member.user_id)
    # Lock the member row to serialize repeated updates for this person's status.
    db.session.get(type(member), (room.id, member.user_id), with_for_update=True)
    row = db.session.get(DeadlineCompletion, (deadline.id, member.user_id))
    if data['completed'] and row is None:
        db.session.add(DeadlineCompletion(deadline_id=deadline.id, user_id=member.user_id))
    elif not data['completed'] and row:
        db.session.delete(row)
    db.session.commit()
    load_completions([deadline], member.user_id)
    return deadline_data(deadline, member.user_id, role)

