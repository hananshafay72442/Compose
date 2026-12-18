import math
import re
import time
from functools import wraps
from threading import RLock
from uuid import UUID

from flask import current_app, request
from flask_socketio import join_room, leave_room
from sqlalchemy import func, select

from ..extensions import db, socketio
from ..contributions import credit
from ..models.whiteboard import BoardElement
from ..rooms.permissions import MODERATORS, RoomAccessError, require_room
from ..rooms.permission_policy import room_permission

# The existing app uses one threaded Socket.IO worker. A room lock orders its
# join snapshot, idempotent commits and undo events in that worker.
_order = RLock()
_joined = {}
_preview_times = {}
FILLABLE_TOOLS = {"rectangle", "ellipse", "polygon"}
SKETCH_TOOLS = FILLABLE_TOOLS | {"line", "arrow", "polyline", "text", "pen"}
HEX_COLOR = re.compile(r"#(?:[a-fA-F0-9]{3}|[a-fA-F0-9]{4}|[a-fA-F0-9]{6}|[a-fA-F0-9]{8})")


def channel(room_id, board_id=None):
    return f"whiteboard:{room_id}" + (f":{board_id}" if board_id is not None else "")


def presence(room_id, board_id=None):
    ids = {info[4] for info in _joined.values() if info[1] == room_id} if board_id is None else {board_id}
    for current in ids:
        participants = socketio.server.manager.get_participants("/", channel(room_id, current))
        people = {info[2]: info[3] for sid, _ in participants if (info := _joined.get(sid))}
        socketio.emit("board:presence", {"people": list(people.values())}, to=channel(room_id, current))


def revoke_access(room_id, user_id):
    with _order:
        for sid, info in list(_joined.items()):
            if info[1] == room_id and info[2] == user_id:
                socketio.server.leave_room(sid, channel(room_id, info[4]), namespace="/")
                _joined.pop(sid, None)
                _preview_times.pop(sid, None)
                socketio.emit("board:peer-left", {"peer": sid}, to=channel(room_id, info[4]))
                presence(room_id, info[4])


def action_key(value):
    try:
        return str(UUID(value))
    except (ValueError, TypeError, AttributeError):
        raise RoomAccessError("Invalid drawing action.") from None


def normalize(element):
    if not isinstance(element, dict):
        raise RoomAccessError("Invalid drawing.")
    tool = element.get("tool", "pen")
    if tool == "sketch":
        from .sketch import normalize_sketch
        return normalize_sketch(element, normalize, SKETCH_TOOLS)
    if not isinstance(tool, str):
        raise RoomAccessError("Unknown drawing tool.")
    if tool in {"stroke-erase", "move"}:
        targets = element.get("targets")
        if not isinstance(targets, list) or not 1 <= len(targets) <= 5000 or any(type(x) is not int or not 0 < x <= 2147483647 for x in targets):
            raise RoomAccessError("Choose valid drawing objects.")
        result = {"tool": tool, "color": "transparent", "strokeWidth": 1, "points": [], "targets": list(dict.fromkeys(targets))}
        if tool == 'move':
            for key in ('dx', 'dy'):
                value = element.get(key)
                if type(value) not in (int, float) or abs(value) > 1e9 or not math.isfinite(value):
                    raise RoomAccessError('Choose a valid move distance.')
                result[key] = round(value * 2) / 2
        return result
    if tool not in SKETCH_TOOLS and tool != "eraser":
        raise RoomAccessError("Unknown drawing tool.")
    color, width, points = element.get("color"), element.get("strokeWidth"), element.get("points")
    if not isinstance(color, str) or not (color == "transparent" or HEX_COLOR.fullmatch(color)):
        raise RoomAccessError("Choose a valid ink color.")
    if type(width) not in (float, int) or not 1 <= width <= 64:
        raise RoomAccessError("Choose a valid stroke width.")
    if not isinstance(points, list) or not 1 <= len(points) <= 5000 or (tool in {"rectangle", "ellipse", "line", "arrow"} and len(points) != 2):
        raise RoomAccessError("Invalid drawing points.")
    if tool in {"polyline", "polygon"} and not (3 if tool == "polygon" else 2) <= len(points) <= 16:
        raise RoomAccessError("Invalid path points.")
    cleaned = []
    for point in points:
        if not isinstance(point, dict) or any(type(point.get(k)) not in (float, int) or abs(point[k]) > 1e9 or not math.isfinite(point[k]) for k in ("x", "y")):
            raise RoomAccessError("Invalid drawing coordinates.")
        cleaned.append({k: round(point[k] * 2) / 2 for k in ("x", "y")})
    result = {"tool": tool, "color": color, "strokeWidth": width, "points": cleaned}
    fill = element.get("fill")
    if fill is not None:
        if tool not in FILLABLE_TOOLS or not isinstance(fill, str) or not HEX_COLOR.fullmatch(fill):
            raise RoomAccessError("Choose a valid fill color for a closed shape.")
        result["fill"] = fill
    if tool == "text":
        text = element.get("text")
        if not isinstance(text, str) or not 1 <= len(text.strip()) <= 160 or len(points) != 1 or len(text.splitlines()) != 1:
            raise RoomAccessError("Enter a line of text of up to 160 characters.")
        result["text"] = text.strip()
    return result


def access(token=None, *, writing=False, lock=True):
    previous = _joined.get(request.sid)
    token = token or (previous[0] if previous else None)
    if not isinstance(token, str):
        raise RoomAccessError("Open a room's whiteboard first.", 404)
    room, member, role = require_room(token=token, writing=writing, lock=lock)
    if not room.whiteboard_enabled:
        raise RoomAccessError("The whiteboard is disabled in this room.", 403)
    if writing and not room_permission(room, role, "whiteboard", member=member):
        raise RoomAccessError("Drawing is restricted by the room settings.", 403)
    return room, member, role


def answer(fn):
    @wraps(fn)
    def wrapped(payload):
        try:
            with _order:
                # Socket events do not run Flask-WTF's HTTP hook. The socket
                # connection already requires a valid session and CSRF token.
                return {"ok": True, **fn(payload)}
        except RoomAccessError as error:
            db.session.rollback()
            return {"ok": False, "error": str(error)}
        except Exception:
            db.session.rollback()
            current_app.logger.exception("Whiteboard event failed")
            return {"ok": False, "retryable": True, "error": "The drawing could not be saved. Reconnecting…"}
    return wrapped


def active_board(room):
    from ..rooms.whiteboards import find_board
    info = _joined.get(request.sid)
    if info is None or info[1] != room.id:
        raise RoomAccessError('Open this board first.', 404)
    return find_board(room, info[4])


def validate_targets(element, board_id):
    if element['tool'] not in {'move', 'stroke-erase'}:
        return
    targets = element['targets']
    query = select(BoardElement.id).where(BoardElement.board_id == board_id, BoardElement.id.in_(targets))
    if element['tool'] == 'move':
        query = query.where(BoardElement.active.is_(True), BoardElement.element['tool'].as_string().not_in(['eraser', 'stroke-erase', 'move']))
    if set(db.session.scalars(query)) != set(targets):
        raise RoomAccessError('Some selected objects are no longer available on this board.', 409)


@answer
def join(payload):
    from ..rooms.whiteboards import default_board, find_board
    token = payload.get('token') if isinstance(payload, dict) else payload
    if not isinstance(token, str) or not token:
        raise RoomAccessError('Open a valid room first.', 404)
    room, member, role = access(token)
    board_id = payload.get('boardId') if isinstance(payload, dict) else None
    board = default_board(room) if board_id is None else find_board(room, board_id)
    previous = _joined.get(request.sid)
    if previous and (previous[1] != room.id or previous[4] != board.id):
        leave_room(channel(previous[1], previous[4]))
        if previous[1] != room.id:
            leave_room(channel(previous[1]))
        socketio.emit('board:peer-left', {'peer': request.sid}, to=channel(previous[1], previous[4]))
        presence(previous[1], previous[4])
    from ..auth.services import session_user
    _joined[request.sid] = (token, room.id, member.user_id, session_user().name, board.id)
    join_room(channel(room.id))
    join_room(channel(room.id, board.id))
    presence(room.id, board.id)
    rows = db.session.scalars(select(BoardElement).where(BoardElement.board_id == board.id).order_by(BoardElement.id)).all()
    return {"board": {"id": board.id, "publicId": f'{token}:{board.id}', "title": board.title, "elements": [row.to_dict() for row in rows],
                      "viewport": {"x": 0, "y": 0, "zoom": 1}}}


@answer
def commit(payload):
    room, member, _ = access(writing=True)
    if not isinstance(payload, dict):
        raise RoomAccessError("Invalid drawing action.")
    board = active_board(room)
    key, element = action_key(payload.get("key")), normalize(payload.get("element"))
    row = db.session.scalar(select(BoardElement).where(BoardElement.room_id == room.id, BoardElement.action_key == key))
    if row is not None and row.board_id != board.id:
        raise RoomAccessError("This action belongs to another board.", 403)
    if row is not None and row.author_id != member.user_id:
        raise RoomAccessError("This action belongs to another member.", 403)
    if row is None:
        validate_targets(element, board.id)
        count = db.session.scalar(select(func.count()).select_from(BoardElement).where(BoardElement.board_id == board.id))
        if count >= 5000:
            raise RoomAccessError("This board has reached its 5,000 action limit.")
        row = BoardElement(room_id=room.id, board_id=board.id, author_id=member.user_id, action_key=key, element=element)
        db.session.add(row)
        db.session.flush()
        credit(room.id,member.user_id,'board',room.id,'Whiteboard editing session',daily=True)
        db.session.commit()
    data = row.to_dict()
    socketio.emit("board:change", {"element": data, "peer": request.sid, "key": key}, to=channel(room.id, board.id))
    return {"element": data}


@answer
def history(payload):
    room, member, _ = access(writing=True)
    if not isinstance(payload, dict) or type(payload.get("active")) is not bool:
        raise RoomAccessError("Invalid history action.")
    board = active_board(room)
    row = db.session.scalar(select(BoardElement).where(BoardElement.board_id == board.id, BoardElement.action_key == action_key(payload.get("key")), BoardElement.author_id == member.user_id))
    if row is None:
        raise RoomAccessError("Drawing action not found.", 404)
    row.active = payload["active"]
    db.session.commit()
    socketio.emit("board:change", {"element": row.to_dict()}, to=channel(room.id, board.id))
    return {"element": row.to_dict()}


def preview(payload):
    try:
        room, _, _ = access(writing=True, lock=False)
        if not isinstance(payload, dict):
            return
        key = action_key(payload.get("key"))
        now = time.monotonic()
        if payload.get("element") is not None and now - _preview_times.get(request.sid, 0) < .035:
            return
        _preview_times[request.sid] = now
        board = active_board(room)
        element = normalize(payload["element"]) if payload.get("element") is not None else None
        if element:
            validate_targets(element, board.id)
        socketio.emit("board:preview", {"peer": request.sid, "key": key, "element": element}, to=channel(room.id, board.id), skip_sid=request.sid)
    except RoomAccessError:
        pass


def disconnect(*_args):
    with _order:
        info = _joined.pop(request.sid, None)
        _preview_times.pop(request.sid, None)
        if info:
            socketio.emit("board:peer-left", {"peer": request.sid}, to=channel(info[1], info[4]))
            presence(info[1], info[4])


def register_board_events():
    for event, handler in {"board:join": join, "board:commit": commit, "board:history": history, "board:preview": preview, "disconnect": disconnect}.items():
        socketio.on_event(event, handler)
