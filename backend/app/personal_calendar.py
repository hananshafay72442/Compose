"""One membership-checked timeline shared by the personal UI and subscription."""
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
from flask import request
from sqlalchemy import and_, or_, select
from .extensions import db
from .models import Room, RoomMember, RoomDeadline, RoomTask, RoomEvent
from .moellim.models import MoodleActivity
from .moellim.sharing import personal_deadlines_for, room_deadlines_for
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
    university_query = personal_deadlines_for(user_id)
    if start is not None:
        university_query = university_query.where(MoodleActivity.due_at >= start, MoodleActivity.due_at < end)
    university = db.session.scalars(university_query).all()
    deadline_query = room_deadlines_for(user_id, prefer_personal=True)
    # Date-only entries belong to their stored calendar date, across display time zones.
    if start is not None:
        deadline_query = deadline_query.where(or_(
            and_(RoomDeadline.due_at >= start, RoomDeadline.due_at < end),
            and_(RoomDeadline.due_date.is_not(None), RoomDeadline.due_at >= start - timedelta(days=2),
                 RoomDeadline.due_at < end + timedelta(days=2))))
    deadlines = db.session.scalars(deadline_query).all()
    load_completions(deadlines, user_id)
    result = []
    def add(row, kind, at, completed, url, room=None, due_date=None, description=''):
        result.append(dict(id=row.id, kind=kind, title=row.title, at=at.isoformat() + 'Z',
            dueDate=due_date.isoformat() if due_date else None, completed=completed,
            category=getattr(row, 'category', kind), url=url, isEvent=kind == 'event' or getattr(row, 'is_event', False),
            sourceName=room.room_name if room else getattr(row, 'course', 'University'),
            description=description, roomId=room.id if room else None,
            endAt=(at + timedelta(minutes=row.duration_minutes)).isoformat() + 'Z' if kind == 'event' else None))
    for row in university:
        add(row, 'university', row.due_at, row.completed_at is not None,
            f'/dashboard/university?activity={row.id}', description=row.description)
    for row in deadlines:
        room = rooms[row.room_id]
        completed = row.completed_at is not None or row._completion_status[1] is not None
        add(row, 'deadline', row.due_at, completed,
            f'/dashboard/rooms/{room.token}?view=deadlines&deadline={row.id}', room, row.due_date, row.description)
    for row in db.session.scalars(visible(RoomTask, RoomTask.due_at).where(RoomTask.due_at.is_not(None))):
        room = rooms[row.room_id]
        add(row, 'task', row.due_at, row.status == 'completed',
            f'/dashboard/rooms/{room.token}?view=tasks&task={row.id}', room, description=row.description)
    for row in db.session.scalars(visible(RoomEvent, RoomEvent.starts_at).where(RoomEvent.cancelled_at.is_(None))):
        room = rooms[row.room_id]
        add(row, 'event', row.starts_at, False, f'/dashboard/rooms/{room.token}',
            room, description=row.description + (' · ' + row.location if row.location else ''))
    return sorted(result, key=lambda item: (item['dueDate'] or item['at'], item['kind'], item['id']))
