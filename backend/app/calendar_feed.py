"""Read-only per-member iCalendar subscriptions. Never store the bearer URL."""
from datetime import timedelta
from hashlib import sha256
from secrets import token_urlsafe
from urllib.parse import urlsplit

from flask import Blueprint, Response, current_app, jsonify, request
from sqlalchemy import or_, select, update

from .extensions import db
from .models import CalendarSubscription, PersonalCalendarSubscription, Room, RoomDeadline, RoomMember, RoomTask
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
    personal = db.session.scalar(select(PersonalCalendarSubscription).where(PersonalCalendarSubscription.token_hash == digest))
    if personal:
        lines = personal_lines(personal.user_id)
        response = Response('\r\n'.join(fold(line) for line in lines) + '\r\n',
                            content_type='text/calendar; charset=utf-8')
        if request.method == 'GET' and request.user_agent.string.split('/', 1)[0].lower() == 'google-calendar-importer':
            fetched_at = utc_now()
            # A concurrent link replacement must never inherit this request's activity.
            db.session.execute(update(PersonalCalendarSubscription).where(
                PersonalCalendarSubscription.token_hash == digest,
                or_(PersonalCalendarSubscription.google_fetched_at.is_(None),
                    PersonalCalendarSubscription.google_fetched_at <= fetched_at),
            ).values(google_fetched_at=fetched_at, google_feed_digest=feed_digest(lines)))
            db.session.commit()
        return response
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
    from .deadlines.routes import load_completions
    from .moellim.sharing import room_deadlines_for

    now = stamp(utc_now())
    for model, kind in ((RoomDeadline, 'deadline'), (RoomTask, 'task')):
        if kind == 'deadline':
            query = room_deadlines_for(subscription.user_id, room.id)
        else:
            query = select(model).where(model.room_id == room.id, model.due_at.is_not(None))
        rows = db.session.scalars(query.order_by(model.due_at, model.id)).all()
        if kind == 'deadline':
            load_completions(rows, subscription.user_id)
        for row in rows:
            completed = (row.completed_at is not None or row._completion_status[1] is not None) if kind == 'deadline' else row.status == 'completed'
            title = ('[Completed] ' if completed else '') + row.title
            label = 'Event' if kind == 'deadline' and row.is_event else kind.capitalize()
            lines.extend(['BEGIN:VEVENT', f'UID:{kind}-{row.id}@{host}', 'DTSTAMP:' + now,
                          'DTSTART:' + stamp(row.due_at),
                          'DTEND:' + stamp(row.due_at + timedelta(minutes=5)),
                          'SUMMARY:' + escape(title),
                          'DESCRIPTION:' + escape(label + ' in ' + room.room_name + '. Open Compose for details.'),
                          f'URL:{origin()}/dashboard/rooms/{room.token}?view={kind}s&{kind}={row.id}',
                          'TRANSP:TRANSPARENT', 'END:VEVENT'])
    lines.append('END:VCALENDAR')
    return Response('\r\n'.join(fold(line) for line in lines) + '\r\n',
                    content_type='text/calendar; charset=utf-8')




@calendar_bp.get('/personal')
def personal_calendar():
    from .account import current_user
    from .personal_calendar import calendar_items, month_range
    user = current_user()
    start, end = month_range()
    month = request.args['month']
    items = calendar_items(user.id, start, end)
    return {'items': [item for item in items if not item['dueDate'] or item['dueDate'].startswith(month)]}


def feed_digest(lines):
    # DTSTAMP is generated at request time even when all events are identical.
    return sha256('\r\n'.join(line for line in lines if not line.startswith('DTSTAMP:')).encode()).hexdigest()


def subscription_status(row, *, compare=False):
    if row is None:
        return {'enabled': False}
    status = {'enabled': True, 'linkId': sha256(row.token_hash.encode()).hexdigest()[:16]}
    if row.google_fetched_at:
        status['googleFetchedAt'] = row.google_fetched_at.isoformat() + 'Z'
        status['inactive'] = utc_now() - row.google_fetched_at > timedelta(hours=48)
        if compare:
            status['changesPending'] = row.google_feed_digest != feed_digest(personal_lines(row.user_id))
    return status


@calendar_bp.route('/personal/subscription', methods=['GET', 'POST', 'DELETE'])
def personal_subscription():
    from .account import current_user
    user = current_user()
    row = db.session.get(PersonalCalendarSubscription, user.id)
    if request.method in ('GET', 'HEAD'):
        return subscription_status(row, compare=request.args.get('details') == '1')
    if request.method == 'DELETE':
        if row:
            db.session.delete(row)
            db.session.commit()
        return {'enabled': False}
    key = token_urlsafe(32)
    digest = sha256(key.encode('ascii')).hexdigest()
    if row is None:
        row = PersonalCalendarSubscription(user_id=user.id, token_hash=digest)
        db.session.add(row)
    else:
        row.token_hash = digest
        row.google_fetched_at = None
        row.google_feed_digest = None
    status = subscription_status(row)
    db.session.commit()
    return {**status, 'url': f'{origin()}/api/calendar/feed/{key}.ics'}


def personal_lines(user_id):
    from datetime import date
    from .personal_calendar import calendar_items
    lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Compose//Personal calendar//EN',
             'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Compose']
    host = urlsplit(origin()).hostname or 'compose.local'
    now = stamp(utc_now())
    for item in calendar_items(user_id):
        # Never include submission evidence, descriptions or other member details.
        lines.extend(['BEGIN:VEVENT', f"UID:personal-{item['kind']}-{item['id']}@{host}", 'DTSTAMP:' + now])
        if item['dueDate']:
            day = date.fromisoformat(item['dueDate'])
            lines.extend(['DTSTART;VALUE=DATE:' + day.strftime('%Y%m%d'),
                          'DTEND;VALUE=DATE:' + (day + timedelta(days=1)).strftime('%Y%m%d')])
        else:
            from datetime import datetime
            at = datetime.fromisoformat(item['at'].replace('Z', '+00:00'))
            lines.extend(['DTSTART:' + stamp(at), 'DTEND:' + stamp(datetime.fromisoformat(item['endAt'].replace('Z', '+00:00')) if item.get('endAt') else at + timedelta(minutes=5))])
        title = ('[Completed] ' if item['completed'] else '') + item['title']
        lines.extend(['SUMMARY:' + escape(title), 'DESCRIPTION:' + escape(item['sourceName']),
                      'URL:' + origin() + item['url'], 'TRANSP:TRANSPARENT', 'END:VEVENT'])
    lines.append('END:VCALENDAR')
    return lines
