"""One membership-checked timeline shared by the personal UI and subscription."""
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
from flask import request
from sqlalchemy import select
from .extensions import db
from .models import Room, RoomMember, RoomDeadline, RoomTask, RoomEvent
from .moellim.models import MoodleActivity, UniversityRoomDeadline
from .rooms.permissions import RoomAccessError
from .deadlines.routes import load_completions


def month_range():
    try:
        start = datetime.strptime(request.args.get('month', ''), '%Y-%m')
        if start.strftime('%Y-%m') != request.args.get('month'):
            raise ValueError()
        zone_name = request.args.get('zone', 'UTC')
        if not 2000 <= start.year <= 2200 or len(zone_name) > 64:
            raise ValueError()
        zone = ZoneInfo(zone_name)
        end = (start + timedelta(days=32)).replace(day=1)
        return tuple(d.replace(tzinfo=zone).astimezone(timezone.utc).replace(tzinfo=None) for d in (start, end))
    except (ValueError, TypeError, ZoneInfoNotFoundError):
        raise RoomAccessError('Choose a calendar month and time zone.') from None


def calendar_items(user_id, start=None, end=None):
    memberships = db.session.execute(select(Room, RoomMember).join(RoomMember, RoomMember.room_id == Room.id)
                                      .where(RoomMember.user_id == user_id)).all()
    rooms = {r.id: r for r, _ in memberships}
    def visible(model, column):
        query = select(model).where(model.room_id.in_(rooms))
        if start is not None:
            query = query.where(column >= start, column < end)
        return query.order_by(column, model.id)
    university_query = select(MoodleActivity).where(MoodleActivity.user_id == user_id, MoodleActivity.due_at.is_not(None))
    if start is not None:
        university_query = university_query.where(MoodleActivity.due_at >= start, MoodleActivity.due_at < end)
    university = db.session.scalars(university_query).all()
    # All identities, even outside this month, so a personalized due date wins.
    own_origins = set(db.session.scalars(select(MoodleActivity.origin_key).where(
        MoodleActivity.user_id == user_id, MoodleActivity.origin_key.is_not(None))))
    mappings = dict(db.session.execute(select(UniversityRoomDeadline.deadline_id, UniversityRoomDeadline.source_key)
                                      .where(UniversityRoomDeadline.room_id.in_(rooms))).all())
    deadlines = db.session.scalars(visible(RoomDeadline, RoomDeadline.due_at)).all()
    # Date-only entries belong to their stored calendar date, across display time zones.
    if start is not None:
        extra = db.session.scalars(select(RoomDeadline).where(RoomDeadline.room_id.in_(rooms),
            RoomDeadline.due_date.is_not(None), RoomDeadline.due_at >= start - timedelta(days=2),
            RoomDeadline.due_at < end + timedelta(days=2))).all()
        deadlines = list({r.id: r for r in deadlines + extra}.values())
    load_completions(deadlines, user_id)
    result, seen = [], set()
    def add(row, kind, at, completed, url, room=None, due_date=None, origin=None, description=''):
        identity = ('university', origin) if origin else (kind, row.id)
        if identity in seen:
            return
        seen.add(identity)
        result.append(dict(id=row.id, kind=kind, title=row.title, at=at.isoformat() + 'Z',
            dueDate=due_date.isoformat() if due_date else None, completed=completed,
            category=getattr(row, 'category', kind), url=url,
            sourceName=room.room_name if room else getattr(row, 'course', 'University'),
            description=description, roomId=room.id if room else None,
            endAt=(at + timedelta(minutes=row.duration_minutes)).isoformat() + 'Z' if kind == 'event' else None))
    for row in university:
        add(row, 'university', row.due_at, row.completed_at is not None,
            f'/dashboard/university?activity={row.id}', origin=row.origin_key, description=row.description)
    for row in deadlines:
        origin = mappings.get(row.id)
        if origin in own_origins:
            continue
        room = rooms[row.room_id]
        completed = row.completed_at is not None or row._completion_status[1] is not None
        add(row, 'deadline', row.due_at, completed,
            f'/dashboard/rooms/{room.token}?view=deadlines&deadline={row.id}', room, row.due_date, origin, row.description)
    for row in db.session.scalars(visible(RoomTask, RoomTask.due_at).where(RoomTask.due_at.is_not(None))):
        room = rooms[row.room_id]
        add(row, 'task', row.due_at, row.status == 'completed',
            f'/dashboard/rooms/{room.token}?view=tasks&task={row.id}', room, description=row.description)
    for row in db.session.scalars(visible(RoomEvent, RoomEvent.starts_at).where(RoomEvent.cancelled_at.is_(None))):
        room = rooms[row.room_id]
        add(row, 'event', row.starts_at, False, f'/dashboard/rooms/{room.token}',
            room, description=row.description + (' · ' + row.location if row.location else ''))
    return sorted(result, key=lambda item: (item['dueDate'] or item['at'], item['kind'], item['id']))
