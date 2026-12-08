from datetime import timezone

from flask import Blueprint, request
from sqlalchemy import func, select, literal, union_all, or_
from sqlalchemy.exc import SQLAlchemyError

from ..account import current_user
from ..extensions import db
from ..models import Room, RoomMember
from ..models.announcements import Announcements
from ..models.deadlines import RoomDeadline, completed_for
from ..models.events import RoomEvent
from ..moellim.models import MoodleActivity
from ..moellim.sharing import without_personal_copies
from ..moellim import deadline_data as moodle_deadline_data
from ..models.messaging import utc_now
from ..rooms.permissions import RoomAccessError, MODERATORS
from ..rooms.permission_policy import room_permission
from ..deadlines.routes import deadline_data, load_completions

dashboard_bp = Blueprint('dashboard', __name__, url_prefix='/api/dashboard')
PREVIEW_LIMIT = 5


def timestamp(value):
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc).isoformat().replace('+00:00', 'Z')


def room_item(row, room):
    return {'id': row.id, 'title': row.title, 'roomToken': room.token, 'roomName': room.room_name}


@dashboard_bp.errorhandler(RoomAccessError)
def access_error(error):
    db.session.rollback()
    return {'error': str(error)}, error.status


@dashboard_bp.errorhandler(SQLAlchemyError)
def database_error(error):
    db.session.rollback()
    return {'error': 'Could not load your dashboard. Please try again.'}, 500


@dashboard_bp.after_request
def no_cache(response):
    response.headers['Cache-Control'] = 'private, no-store'
    return response


@dashboard_bp.get('/overview')
def overview():
    user = current_user()
    now = utc_now()

    # Each query checks current membership, including after someone leaves a room.
    def visible(model):
        return (select(model, Room)
                .join(Room, model.room_id == Room.id)
                .join(RoomMember, RoomMember.room_id == Room.id)
                .where(RoomMember.user_id == user.id))

    announcements = db.session.execute(visible(Announcements)
        .order_by(Announcements.created_at.desc(), Announcements.id.desc())
        .limit(PREVIEW_LIMIT)).all()
    events = db.session.execute(visible(RoomEvent)
        .where(RoomEvent.cancelled_at.is_(None), RoomEvent.starts_at >= now)
        .order_by(RoomEvent.starts_at, RoomEvent.id).limit(PREVIEW_LIMIT)).all()
    deadlines = db.session.execute(without_personal_copies(visible(RoomDeadline), user.id)
        .where(RoomDeadline.completed_at.is_(None), ~completed_for(user.id))
        .order_by(RoomDeadline.due_at, RoomDeadline.id).limit(PREVIEW_LIMIT)).all()
    room_count = db.session.scalar(select(func.count()).select_from(RoomMember)
        .where(RoomMember.user_id == user.id))

    return {
        'asOf': timestamp(now),
        'roomCount': room_count,
        'announcements': [{**room_item(row, room), 'announcement': row.announcement[:240],
                           'createdAt': timestamp(row.created_at)} for row, room in announcements],
        'events': [{**room_item(row, room), 'startsAt': timestamp(row.starts_at),
                    'durationMinutes': row.duration_minutes} for row, room in events],
        'deadlines': sorted([{**room_item(row, room), 'dueAt': timestamp(row.due_at), 'dueDate': row.due_date.isoformat() if row.due_date else None,
                       'overdue': row.due_at < now} for row, room in deadlines] +
                       [moodle_deadline_data(row) for row in db.session.scalars(select(MoodleActivity).where(
                           MoodleActivity.user_id == user.id, MoodleActivity.due_at.is_not(None), MoodleActivity.completed_at.is_(None))
                           .order_by(MoodleActivity.due_at, MoodleActivity.id).limit(PREVIEW_LIMIT))],
                       key=lambda item: (item['dueAt'], str(item['id'])))[:PREVIEW_LIMIT],
    }


@dashboard_bp.get('/deadlines')
def deadlines():
    user = current_user()
    memberships = db.session.execute(
        select(Room, RoomMember).join(RoomMember, RoomMember.room_id == Room.id)
        .where(RoomMember.user_id == user.id).order_by(Room.room_name, Room.id)
    ).all()
    rooms = {room.id: room for room, _ in memberships}
    members = {room.id: member for room, member in memberships}
    roles = {room.id: 'owner' if room.owner_id == user.id else member.role
             for room, member in memberships}
    completed = request.args.get('completed', 'false')
    source = request.args.get('source', 'all')
    try:
        limit = int(request.args.get('limit', 50))
        offset = int(request.args.get('offset', 0))
        room_id = int(request.args['roomId']) if request.args.get('roomId') else None
        if source not in ('all', 'room', 'moellim') or completed not in ('true', 'false') or not 1 <= limit <= 100 or not 0 <= offset <= 10000:
            raise ValueError()
    except ValueError:
        raise RoomAccessError('Invalid deadline page.') from None
    if room_id is not None and room_id not in rooms:
        raise RoomAccessError('Room not found, or you have not joined it yet.', 404)
    ids = [room_id] if room_id is not None else list(rooms)
    query = select(RoomDeadline).where(RoomDeadline.room_id.in_(ids))
    done = or_(RoomDeadline.completed_at.is_not(None), completed_for(user.id))
    query = query.where(done if completed == 'true' else ~done)
    if source == 'all' and room_id is None:
        query = without_personal_copies(query, user.id)
    if source == 'moellim':
        query = query.where(literal(False))
    room_query = query.with_only_columns(literal('room').label('source'), RoomDeadline.id.label('id'),
                                         RoomDeadline.due_at.label('due_at'))
    moodle_query = select(literal('moellim').label('source'), MoodleActivity.id.label('id'),
                          MoodleActivity.due_at.label('due_at')).where(
        MoodleActivity.user_id == user.id, MoodleActivity.due_at.is_not(None))
    moodle_query = moodle_query.where(MoodleActivity.completed_at.is_not(None) if completed == 'true' else MoodleActivity.completed_at.is_(None))
    if room_id is not None or source == 'room':
        moodle_query = moodle_query.where(literal(False))
    timeline = union_all(room_query, moodle_query).subquery()
    page = db.session.execute(select(timeline).order_by(timeline.c.due_at, timeline.c.source, timeline.c.id)
                              .offset(offset).limit(limit + 1)).all()
    room_rows = {row.id: row for row in db.session.scalars(select(RoomDeadline).where(
        RoomDeadline.id.in_([item.id for item in page if item.source == 'room'])))}
    moodle_rows = {row.id: row for row in db.session.scalars(select(MoodleActivity).where(
        MoodleActivity.id.in_([item.id for item in page if item.source == 'moellim'])))}
    load_completions(list(room_rows.values()), user.id)
    def room_info(room):
        return {'id': room.id, 'token': room.token, 'name': room.room_name,
                'archived': room.archived_at is not None,
                'canCreate': room.archived_at is None and
                room_permission(room, roles[room.id], 'create_events', member=members[room.id])}
    choices = [room_info(room) for room in rooms.values()]
    def serialize(item):
        if item.source == 'moellim':
            return moodle_deadline_data(moodle_rows[item.id])
        row = room_rows[item.id]
        return {**deadline_data(row, user.id, roles[row.room_id]),
                'roomName': rooms[row.room_id].room_name,
                'canEdit': rooms[row.room_id].archived_at is None and
                (row.creator_id == user.id or roles[row.room_id] in MODERATORS)}
    return {'deadlines': [serialize(item) for item in page[:limit]],
            'rooms': choices,
            'canCreate': any(room['canCreate'] and room['id'] in ids for room in choices),
            'nextOffset': offset + limit if len(page) > limit else None}
