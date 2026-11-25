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

# The existing app uses one threaded Socket.IO worker. A room lock orders its
# join snapshot, idempotent commits and undo events in that worker.
_order = RLock()
_joined = {}
_preview_times = {}


def channel(room_id):
    return f"whiteboard:{room_id}"


def presence(room_id):
    participants = socketio.server.manager.get_participants("/", channel(room_id))
    people = {info[2]: info[3] for sid, _ in participants if (info := _joined.get(sid))}
    socketio.emit("board:presence", {"people": list(people.values())}, to=channel(room_id))


def action_key(value):
    try:
        return str(UUID(value))
    except (ValueError, TypeError, AttributeError):
        raise RoomAccessError("Invalid drawing action.") from None


def normalize(element):
    if not isinstance(element, dict):
        raise RoomAccessError("Invalid drawing.")
    tool = element.get("tool", "pen")
    if tool == "stroke-erase":
        targets = element.get("targets")
        if not isinstance(targets, list) or not 1 <= len(targets) <= 5000 or any(type(x) is not int or not 0 < x <= 2147483647 for x in targets):
            raise RoomAccessError("Choose valid strokes to erase.")
        return {"tool": tool, "color": "transparent", "strokeWidth": 1, "points": [], "targets": list(dict.fromkeys(targets))}
    if tool not in {"pen", "eraser", "rectangle", "ellipse", "line", "arrow", "text"}:
        raise RoomAccessError("Unknown drawing tool.")
    color, width, points = element.get("color"), element.get("strokeWidth"), element.get("points")
    if not isinstance(color, str) or not (color == "transparent" or re.fullmatch(r"#(?:[a-fA-F0-9]{3}|[a-fA-F0-9]{4}|[a-fA-F0-9]{6}|[a-fA-F0-9]{8})", color)):
        raise RoomAccessError("Choose a valid ink color.")
    if type(width) not in (float, int) or not math.isfinite(width) or not 1 <= width <= 64:
        raise RoomAccessError("Choose a valid stroke width.")
    if not isinstance(points, list) or not 1 <= len(points) <= 5000 or (tool in {"rectangle", "ellipse", "line", "arrow"} and len(points) != 2):
        raise RoomAccessError("Invalid drawing points.")
    cleaned = []
    for point in points:
        if not isinstance(point, dict) or any(type(point.get(k)) not in (float, int) or not math.isfinite(point[k]) or abs(point[k]) > 1e9 for k in ("x", "y")):
            raise RoomAccessError("Invalid drawing coordinates.")
        cleaned.append({k: round(point[k] * 2) / 2 for k in ("x", "y")})
    result = {"tool": tool, "color": color, "strokeWidth": width, "points": cleaned}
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
    if writing and (room.whiteboard_mode == "disabled" or (room.whiteboard_mode == "admins" and role not in MODERATORS)):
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


@answer
def join(token):
    room, member, role = access(token)
    previous = _joined.get(request.sid)
    if previous and previous[1] != room.id:
        leave_room(channel(previous[1]))
        presence(previous[1])
    from ..auth.services import session_user
    _joined[request.sid] = (token, room.id, member.user_id, session_user().name)
    join_room(channel(room.id))
    presence(room.id)
    rows = db.session.scalars(select(BoardElement).where(BoardElement.room_id == room.id).order_by(BoardElement.id)).all()
    return {"board": {"publicId": token, "title": "Whiteboard", "elements": [row.to_dict() for row in rows],
                      "viewport": {"x": 0, "y": 0, "zoom": 1}}}


@answer
def commit(payload):
    room, member, _ = access(writing=True)
    if not isinstance(payload, dict):
        raise RoomAccessError("Invalid drawing action.")
    key, element = action_key(payload.get("key")), normalize(payload.get("element"))
    row = db.session.scalar(select(BoardElement).where(BoardElement.room_id == room.id, BoardElement.action_key == key))
    if row is not None and row.author_id != member.user_id:
        raise RoomAccessError("This action belongs to another member.", 403)
    if row is None:
        count = db.session.scalar(select(func.count()).select_from(BoardElement).where(BoardElement.room_id == room.id))
        if count >= 5000:
            raise RoomAccessError("This board has reached its 5,000 action limit.")
        row = BoardElement(room_id=room.id, author_id=member.user_id, action_key=key, element=element)
        db.session.add(row)
        db.session.flush()
        credit(room.id,member.user_id,'board',room.id,'Whiteboard editing session',daily=True)
        db.session.commit()
    data = row.to_dict()
    socketio.emit("board:change", {"element": data, "peer": request.sid, "key": key}, to=channel(room.id))
    return {"element": data}


@answer
def history(payload):
    room, member, _ = access(writing=True)
    if not isinstance(payload, dict) or type(payload.get("active")) is not bool:
        raise RoomAccessError("Invalid history action.")
    row = db.session.scalar(select(BoardElement).where(BoardElement.room_id == room.id, BoardElement.action_key == action_key(payload.get("key")), BoardElement.author_id == member.user_id))
    if row is None:
        raise RoomAccessError("Drawing action not found.", 404)
    row.active = payload["active"]
    db.session.commit()
    socketio.emit("board:change", {"element": row.to_dict()}, to=channel(room.id))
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
        element = normalize(payload["element"]) if payload.get("element") is not None else None
        socketio.emit("board:preview", {"peer": request.sid, "key": key, "element": element}, to=channel(room.id), skip_sid=request.sid)
    except RoomAccessError:
        pass


def disconnect(*_args):
    with _order:
        info = _joined.pop(request.sid, None)
        _preview_times.pop(request.sid, None)
        if info:
            socketio.emit("board:peer-left", {"peer": request.sid}, to=channel(info[1]))
            presence(info[1])


def register_board_events():
    for event, handler in {"board:join": join, "board:commit": commit, "board:history": history, "board:preview": preview, "disconnect": disconnect}.items():
        socketio.on_event(event, handler)
