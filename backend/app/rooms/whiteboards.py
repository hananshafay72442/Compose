"""Named, room-scoped whiteboards. The room row serializes board creation."""
from functools import wraps
from threading import RLock

from sqlalchemy import select, update
from . import rooms_bp
from .permissions import MODERATORS, RoomAccessError, require_room
from .permission_policy import room_permission
from .workspace_routes import payload
from ..extensions import db, socketio
from ..models import Room
from ..models.whiteboard import BoardElement, RoomWhiteboard

MAX_BOARDS = 5
_catalog_lock = RLock()


def ordered(fn):
    # SQLite does not implement row locks. The app's threaded worker also orders
    # catalog writes locally; database room locks cover separate MySQL workers.
    @wraps(fn)
    def run(*args, **kwargs):
        with _catalog_lock:
            return fn(*args, **kwargs)
    return run


def drawing_allowed(room, role, member):
    return not room.archived_at and room_permission(room, role, 'whiteboard', member=member)


def require_boards(token, writing=False):
    room, member, role = require_room(token=token, writing=writing)
    if not room.whiteboard_enabled:
        raise RoomAccessError('Whiteboard is disabled in this room.', 403)
    if writing and not drawing_allowed(room, role, member):
        raise RoomAccessError('Drawing is restricted by the room settings.', 403)
    return room, member, role


@ordered
def default_board(room):
    # Also supports rooms created by an older app instance during deployment.
    db.session.execute(select(Room.id).where(Room.id == room.id).with_for_update())
    board = db.session.scalar(select(RoomWhiteboard).where(RoomWhiteboard.room_id == room.id).order_by(RoomWhiteboard.id).limit(1).with_for_update())
    if board is None:
        board = RoomWhiteboard(room_id=room.id, title='Whiteboard')
        db.session.add(board)
        db.session.flush()
    db.session.execute(update(BoardElement).where(BoardElement.room_id == room.id, BoardElement.board_id.is_(None)).values(board_id=board.id))
    db.session.commit()
    return board


def find_board(room, board_id):
    if type(board_id) is not int or not 0 < board_id <= 2147483647:
        raise RoomAccessError('Choose a valid board.', 404)
    board = db.session.get(RoomWhiteboard, board_id)
    if board is None or board.room_id != room.id:
        raise RoomAccessError('Board not found.', 404)
    return board


def title(data):
    value = data.get('title')
    if not isinstance(value, str) or not 1 <= len(value.strip()) <= 80:
        raise RoomAccessError('Enter a board name of up to 80 characters.')
    return value.strip()


def board_data(board, room, member, role):
    editable = drawing_allowed(room, role, member)
    return {'id': board.id, 'title': board.title, 'canRename': editable,
            'canDelete': editable and (role in MODERATORS or board.creator_id == member.user_id)}


def changed(room):
    socketio.emit('room:changed', {'area': 'whiteboard'}, to=f'workspace:{room.id}')


@rooms_bp.get('/<token>/whiteboards')
def boards(token):
    room, member, role = require_boards(token)
    default_board(room)
    rows = db.session.scalars(select(RoomWhiteboard).where(RoomWhiteboard.room_id == room.id).order_by(RoomWhiteboard.id)).all()
    return {'boards': [board_data(row, room, member, role) for row in rows], 'maxBoards': MAX_BOARDS,
            'canCreate': drawing_allowed(room, role, member) and len(rows) < MAX_BOARDS}


@rooms_bp.post('/<token>/whiteboards')
@ordered
def create_board(token):
    room, member, role = require_boards(token, writing=True)
    name = title(payload())
    default_board(room)
    # default_board commits; reacquire the parent lock before count + insert.
    db.session.execute(select(Room.id).where(Room.id == room.id).with_for_update())
    count = len(db.session.scalars(select(RoomWhiteboard.id).where(RoomWhiteboard.room_id == room.id).with_for_update()).all())
    if count >= MAX_BOARDS:
        raise RoomAccessError('This room already has five boards. Delete a board before adding another.', 409)
    row = RoomWhiteboard(room_id=room.id, creator_id=member.user_id, title=name)
    db.session.add(row)
    db.session.commit()
    changed(room)
    return board_data(row, room, member, role), 201


@rooms_bp.patch('/<token>/whiteboards/<int:board_id>')
def rename_board(token, board_id):
    room, member, role = require_boards(token, writing=True)
    row = find_board(room, board_id)
    row.title = title(payload())
    db.session.commit()
    socketio.emit('board:renamed', {'id': row.id, 'title': row.title}, to=f'whiteboard:{room.id}:{row.id}')
    changed(room)
    return board_data(row, room, member, role)


@rooms_bp.delete('/<token>/whiteboards/<int:board_id>')
@ordered
def delete_board(token, board_id):
    room, member, role = require_boards(token, writing=True)
    db.session.execute(select(Room.id).where(Room.id == room.id).with_for_update())
    row = find_board(room, board_id)
    if role not in MODERATORS and row.creator_id != member.user_id:
        raise RoomAccessError('Only the board creator or a room admin can delete it.', 403)
    count = len(db.session.scalars(select(RoomWhiteboard.id).where(RoomWhiteboard.room_id == room.id).with_for_update()).all())
    if count <= 1:
        raise RoomAccessError('Keep at least one whiteboard in the room.', 409)
    from sqlalchemy import delete
    db.session.execute(delete(BoardElement).where(BoardElement.board_id == row.id))
    db.session.delete(row)
    db.session.commit()
    from .meetings import stop_board_presentation
    stop_board_presentation(room.id, board_id)
    socketio.emit('board:removed', {'id': board_id}, to=f'whiteboard:{room.id}:{board_id}')
    changed(room)
    return {'ok': True}
