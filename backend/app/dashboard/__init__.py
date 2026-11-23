from datetime import timezone

from flask import Blueprint
from sqlalchemy import func, select
from sqlalchemy.exc import SQLAlchemyError

from ..account import current_user
from ..extensions import db
from ..models import Room, RoomMember
from ..models.announcements import Announcements
from ..models.deadlines import RoomDeadline
from ..models.events import RoomEvent
from ..models.messaging import utc_now
from ..rooms.permissions import RoomAccessError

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
    deadlines = db.session.execute(visible(RoomDeadline)
        .where(RoomDeadline.completed_at.is_(None))
        .order_by(RoomDeadline.due_at, RoomDeadline.id).limit(PREVIEW_LIMIT)).all()
    room_count = db.session.scalar(select(func.count()).select_from(RoomMember)
        .where(RoomMember.user_id == user.id))

    return {
        'roomCount': room_count,
        'announcements': [{**room_item(row, room), 'announcement': row.announcement[:240],
                           'createdAt': timestamp(row.created_at)} for row, room in announcements],
        'events': [{**room_item(row, room), 'startsAt': timestamp(row.starts_at),
                    'durationMinutes': row.duration_minutes} for row, room in events],
        'deadlines': [{**room_item(row, room), 'dueAt': timestamp(row.due_at),
                       'overdue': row.due_at < now} for row, room in deadlines],
    }
