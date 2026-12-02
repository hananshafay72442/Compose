"""Read-only per-member iCalendar subscriptions. Never store the bearer URL."""
from datetime import timedelta
from hashlib import sha256
from secrets import token_urlsafe
from urllib.parse import urlsplit

from flask import Blueprint, Response, current_app, jsonify
from sqlalchemy import select

from .extensions import db
from .models import CalendarSubscription, Room, RoomDeadline, RoomMember, RoomTask, DeadlineCompletion
from .models.messaging import utc_now
from .rooms.permissions import RoomAccessError, require_room

calendar_bp = Blueprint('calendar_feed', __name__, url_prefix='/api/calendar')


@calendar_bp.errorhandler(RoomAccessError)
def access_error(error):
    db.session.rollback()
    return {'error': str(error)}, error.status


@calendar_bp.after_request
def private(response):
    response.headers['Cache-Control'] = 'private, no-store'
    response.headers['Referrer-Policy'] = 'no-referrer'
    response.headers['X-Robots-Tag'] = 'noindex, nofollow'
    return response


def origin():
    return (current_app.config.get('PUBLIC_APP_URL') or 'http://localhost:5173').rstrip('/')


@calendar_bp.get('/rooms/<token>/subscription')
def subscription(token):
    room, member, _ = require_room(token=token)
    row = db.session.get(CalendarSubscription, (room.id, member.user_id))
    return {'enabled': row is not None}


@calendar_bp.post('/rooms/<token>/subscription')
def subscribe(token):
    room, member, _ = require_room(token=token, allow_archived=True)
    key = token_urlsafe(32)
    digest = sha256(key.encode('ascii')).hexdigest()
    row = db.session.get(CalendarSubscription, (room.id, member.user_id))
    if row is None:
        db.session.add(CalendarSubscription(room_id=room.id, user_id=member.user_id,
                                            token_hash=digest))
    else:
        row.token_hash = digest
    db.session.commit()
    return jsonify(enabled=True, url=f'{origin()}/api/calendar/feed/{key}.ics')


@calendar_bp.delete('/rooms/<token>/subscription')
def unsubscribe(token):
    room, member, _ = require_room(token=token, allow_archived=True)
    row = db.session.get(CalendarSubscription, (room.id, member.user_id))
    if row is not None:
        db.session.delete(row)
        db.session.commit()
    return {'enabled': False}


def escape(value):
    return str(value).replace('\\', '\\\\').replace('\r\n', '\n').replace('\r', '\n').replace('\n', '\\n').replace(';', '\\;').replace(',', '\\,')


def fold(line):
    # RFC 5545: fold by UTF-8 octets, without splitting characters.
    parts = []
    current = ''
    size = 0
    for char in line:
        width = len(char.encode('utf-8'))
        if size + width > 75:
            parts.append(current)
            current, size = ' ', 1
        current += char
        size += width
    parts.append(current)
    return '\r\n'.join(parts)


def stamp(value):
    return value.strftime('%Y%m%dT%H%M%SZ')


@calendar_bp.get('/feed/<key>.ics')
def feed(key):
    if len(key) != 43 or not key.isascii() or not all(c.isalnum() or c in '-_' for c in key):
        return {'error': 'Calendar not found.'}, 404
    digest = sha256(key.encode('ascii')).hexdigest()
    result = db.session.execute(
        select(CalendarSubscription, Room).join(Room, Room.id == CalendarSubscription.room_id)
        .join(RoomMember, (RoomMember.room_id == CalendarSubscription.room_id) &
              (RoomMember.user_id == CalendarSubscription.user_id))
        .where(CalendarSubscription.token_hash == digest)
    ).first()
    if result is None:
        return {'error': 'Calendar not found.'}, 404
    subscription, room = result
    lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Compose//Room deadlines//EN',
             'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
             'X-WR-CALNAME:' + escape('Compose · ' + room.room_name)]
    host = urlsplit(origin()).hostname or 'compose.local'
    personal_done = set(db.session.scalars(select(DeadlineCompletion.deadline_id).where(
        DeadlineCompletion.user_id == subscription.user_id)))
    now = stamp(utc_now())
    for model, kind in ((RoomDeadline, 'deadline'), (RoomTask, 'task')):
        rows = db.session.scalars(select(model).where(model.room_id == room.id, model.due_at.is_not(None))
                                  .order_by(model.due_at, model.id))
        for row in rows:
            completed = (row.completed_at is not None or row.id in personal_done) if kind == 'deadline' else row.status == 'completed'
            title = ('[Completed] ' if completed else '') + row.title
            lines.extend(['BEGIN:VEVENT', f'UID:{kind}-{row.id}@{host}', 'DTSTAMP:' + now,
                          'DTSTART:' + stamp(row.due_at),
                          'DTEND:' + stamp(row.due_at + timedelta(minutes=5)),
                          'SUMMARY:' + escape(title),
                          'DESCRIPTION:' + escape(('Deadline' if kind == 'deadline' else 'Task') + ' in ' + room.room_name + '. Open Compose for details.'),
                          f'URL:{origin()}/dashboard/rooms/{room.token}?view={kind}s&{kind}={row.id}',
                          'TRANSP:TRANSPARENT', 'END:VEVENT'])
    lines.append('END:VCALENDAR')
    return Response('\r\n'.join(fold(line) for line in lines) + '\r\n',
                    content_type='text/calendar; charset=utf-8')

