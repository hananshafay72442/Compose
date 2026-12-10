from datetime import datetime, timezone, timedelta
from flask import request
from sqlalchemy import select, literal, union_all
from sqlalchemy.orm import joinedload
from . import events_bp
from ..account import current_user, payload, reminder_minutes
from ..extensions import db, socketio
from ..models import Room, RoomMember
from ..models.events import RoomEvent, EventReminderPreference
from ..models.deadlines import RoomDeadline, completed_for
from ..models.messaging import utc_now
from ..rooms.permissions import RoomAccessError, MODERATORS, require_room
from ..rooms.permission_policy import room_permission


def event_data(event, user_id, role, preference=None):
    return {'id': event.id, 'roomToken': event.room.token, 'roomName': event.room.room_name,
            'isPast': event.starts_at <= utc_now(), 'title': event.title, 'description': event.description, 'location': event.location,
            'startsAt': event.starts_at.isoformat() + 'Z', 'durationMinutes': event.duration_minutes,
            'creatorName': event.creator.name, 'creatorId': event.creator_id,
            'canEdit': event.room.archived_at is None and (event.creator_id == user_id or role in MODERATORS),
            'reminderMinutes': preference.minutes if preference else None, 'version': event.version}


def event_access(event_id):
    event = db.session.get(RoomEvent, event_id)
    if event is None or event.cancelled_at:
        raise RoomAccessError('Event not found.', 404)
    room, member, role = require_room(room_id=event.room_id)
    return event, member, role


def changed(room_id):
    # Invalidation only: the following fetch rechecks membership.
    for user_id in db.session.scalars(select(RoomMember.user_id).where(RoomMember.room_id == room_id)):
        socketio.emit('events:changed', {}, to=f'user:{user_id}')


def validate(data, event=None):
    result = {}
    for key, column, limit, required in [('title', 'title', 120, True), ('description', 'description', 3000, False), ('location', 'location', 300, False)]:
        value = data.get(key, getattr(event, column, '') if event else '')
        if not isinstance(value, str) or len(value.strip()) > limit or (required and not value.strip()):
            raise RoomAccessError(f'{key.capitalize()} must be {"1–" if required else "at most "}{limit} characters.')
        result[column] = value.strip()
    value = data.get('startsAt')
    if event is not None and value is None:
        start = event.starts_at
    else:
        try:
            if not isinstance(value, str) or len(value) > 40:
                raise ValueError()
            start = datetime.fromisoformat(value.replace('Z', '+00:00'))
            if start.tzinfo is None or start.utcoffset() is None:
                raise ValueError()
            start = start.astimezone(timezone.utc).replace(tzinfo=None, microsecond=0)
        except (ValueError, TypeError, OverflowError):
            raise RoomAccessError('Choose a valid event date and time with a time zone.') from None
    if start <= utc_now() or start > utc_now() + timedelta(days=366 * 5):
        raise RoomAccessError('Choose an event time in the future, within five years.')
    duration = data.get('durationMinutes', event.duration_minutes if event else 60)
    if type(duration) is not int or not 5 <= duration <= 1440:
        raise RoomAccessError('Duration must be between 5 and 1440 minutes.')
    result.update(starts_at=start, duration_minutes=duration)
    return result


@events_bp.errorhandler(RoomAccessError)
def error(error):
    db.session.rollback()
    return {'error': str(error)}, error.status


@events_bp.after_request
def no_cache(response):
    response.headers['Cache-Control'] = 'private, no-store'
    return response


@events_bp.get('')
def list_events():
    user = current_user()
    memberships = db.session.execute(select(Room, RoomMember).join(RoomMember, RoomMember.room_id == Room.id).where(RoomMember.user_id == user.id).order_by(Room.room_name)).all()
    roles = {room.id: 'owner' if room.owner_id == user.id else member.role for room, member in memberships}
    query = select(RoomEvent).where(RoomEvent.room_id.in_(roles), RoomEvent.cancelled_at.is_(None))
    token = request.args.get('roomToken')
    if token:
        room, _, _ = require_room(token=token)
        query = query.where(RoomEvent.room_id == room.id)
    query = query.where(RoomEvent.starts_at < utc_now()) if request.args.get('past') == 'true' else query.where(RoomEvent.starts_at >= utc_now())
    try:
        limit, offset = int(request.args.get('limit', 50)), int(request.args.get('offset', 0))
        if not 1 <= limit <= 100 or not 0 <= offset <= 10000:
            raise ValueError()
    except ValueError:
        raise RoomAccessError('Invalid event page.') from None
    order = RoomEvent.starts_at.desc() if request.args.get('past') == 'true' else RoomEvent.starts_at.asc()
    rows = db.session.scalars(query.options(joinedload(RoomEvent.room), joinedload(RoomEvent.creator)).order_by(order, RoomEvent.id).offset(offset).limit(limit + 1)).all()
    preferences = {row.event_id: row for row in db.session.scalars(select(EventReminderPreference).where(EventReminderPreference.user_id == user.id, EventReminderPreference.event_id.in_([event.id for event in rows])))}
    focused = None
    if request.args.get('focus'):
        try:
            focused_id = int(request.args['focus'])
            if not 0 < focused_id <= 2147483647:
                raise ValueError()
        except ValueError:
            raise RoomAccessError('Invalid event link.') from None
        candidate = db.session.get(RoomEvent, focused_id)
        if candidate and candidate.room_id in roles and not candidate.cancelled_at and (not token or candidate.room.token == token):
            preference = db.session.get(EventReminderPreference, (candidate.id, user.id))
            focused = event_data(candidate, user.id, roles[candidate.room_id], preference)
    return {'events': [event_data(event, user.id, roles[event.room_id], preferences.get(event.id)) for event in rows[:limit]],
            'focusedEvent': focused,
            'nextOffset': offset + limit if len(rows) > limit else None,
            'rooms': [{'token': room.token, 'name': room.room_name, 'canCreate': room.archived_at is None and
                       room_permission(room, roles[room.id], 'create_events', member=member)} for room, member in memberships]}


@events_bp.post('')
def create_event():
    user, data = current_user(), payload()
    if not isinstance(data.get('roomToken'), str):
        raise RoomAccessError('Choose a room for the event.')
    room, member, role = require_room(token=data['roomToken'])
    if not room_permission(room, role, 'create_events', member=member):
        raise RoomAccessError('Only room admins can create events here.', 403)
    values = validate(data)
    minutes = reminder_minutes(data.get('reminderMinutes'), optional=True)
    event = RoomEvent(room_id=room.id, creator_id=user.id, **values)
    db.session.add(event)
    db.session.flush()
    preference = None
    if minutes is not None:
        preference = EventReminderPreference(event_id=event.id, user_id=user.id, minutes=minutes)
        db.session.add(preference)
    db.session.commit()
    changed(room.id)
    return event_data(event, user.id, role, preference), 201


@events_bp.patch('/<int:event_id>')
def update_event(event_id):
    event, member, role = event_access(event_id)
    if event.creator_id != member.user_id and role not in MODERATORS:
        raise RoomAccessError('Only the creator or a room admin can edit this event.', 403)
    values = validate(payload(), event)
    if values['starts_at'] != event.starts_at:
        event.version += 1
    for key, value in values.items():
        setattr(event, key, value)
    db.session.commit()
    changed(event.room_id)
    return event_data(event, member.user_id, role, db.session.get(EventReminderPreference, (event.id, member.user_id)))


@events_bp.delete('/<int:event_id>')
def cancel_event(event_id):
    event, member, role = event_access(event_id)
    if event.creator_id != member.user_id and role not in MODERATORS:
        raise RoomAccessError('Only the creator or a room admin can cancel this event.', 403)
    event.cancelled_at = utc_now()
    db.session.commit()
    changed(event.room_id)
    return {'ok': True}


@events_bp.put('/<int:event_id>/reminder')
def set_reminder(event_id):
    event, member, role = event_access(event_id)
    minutes = reminder_minutes(payload().get('minutes'), optional=True)
    row = db.session.get(EventReminderPreference, (event.id, member.user_id))
    if minutes is None:
        if row:
            db.session.delete(row)
    elif row:
        row.minutes = minutes
    else:
        db.session.add(EventReminderPreference(event_id=event.id, user_id=member.user_id, minutes=minutes))
    db.session.commit()
    return {'minutes': minutes}


@events_bp.get('/schedule')
def schedule():
    """Unified upcoming timeline. Existing event and deadline IDs stay separate."""
    user = current_user()
    memberships = db.session.execute(
        select(Room, RoomMember).join(RoomMember, RoomMember.room_id == Room.id)
        .where(RoomMember.user_id == user.id).order_by(Room.room_name)
    ).all()
    rooms = {room.id: room for room, _ in memberships}
    token = request.args.get('roomToken')
    ids = list(rooms)
    if token:
        room, _, _ = require_room(token=token)
        ids = [room.id]
    kind = request.args.get('kind', 'all')
    try:
        limit, offset = int(request.args.get('limit', 50)), int(request.args.get('offset', 0))
        if kind not in ('all', 'event', 'deadline') or not 1 <= limit <= 100 or not 0 <= offset <= 10000:
            raise ValueError()
    except ValueError:
        raise RoomAccessError('Invalid schedule page.') from None
    now = utc_now()
    events = select(literal('event').label('kind'), RoomEvent.id.label('id'),
                    RoomEvent.room_id.label('room_id'), RoomEvent.title.label('title'),
                    RoomEvent.starts_at.label('at')).where(
        RoomEvent.room_id.in_(ids), RoomEvent.cancelled_at.is_(None), RoomEvent.starts_at >= now)
    from ..moellim.sharing import room_deadlines_for
    deadlines = room_deadlines_for(user.id, ids[0] if token else None).with_only_columns(
        literal('deadline').label('kind'), RoomDeadline.id.label('id'),
        RoomDeadline.room_id.label('room_id'), RoomDeadline.title.label('title'),
        RoomDeadline.due_at.label('at')).where(RoomDeadline.completed_at.is_(None), ~completed_for(user.id))
    timeline = (events if kind == 'event' else deadlines if kind == 'deadline' else union_all(events, deadlines)).subquery()
    rows = db.session.execute(select(timeline).order_by(timeline.c.at, timeline.c.kind, timeline.c.id)
                              .offset(offset).limit(limit + 1)).all()
    return {'items': [{'id': row.id, 'kind': row.kind, 'title': row.title,
                       'roomId': row.room_id, 'roomToken': rooms[row.room_id].token,
                       'roomName': rooms[row.room_id].room_name,
                       'at': row.at.isoformat() + 'Z',
                       'overdue': row.kind == 'deadline' and row.at < now}
                      for row in rows[:limit]],
            'rooms': [{'id': room.id, 'token': room.token, 'name': room.room_name,
                       'archived': room.archived_at is not None} for room, _ in memberships],
            'nextOffset': offset + limit if len(rows) > limit else None}
