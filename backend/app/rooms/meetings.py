import base64
import hashlib
import hmac
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from functools import wraps
from secrets import token_hex
from threading import RLock
from time import monotonic

from flask import current_app, request
from flask_socketio import join_room

from . import rooms_bp
from .permissions import MODERATORS, RoomAccessError, require_room
from ..auth.services import session_user
from ..extensions import db, socketio
from ..messaging.events import connect
from ..models.meetings import RoomMeeting

NAMESPACE = "/meetings"
PARTICIPANT_LIMIT = 8
PALETTE = {"#293347", "#3456dd", "#147c66", "#b73453", "#a86814"}
LIFETIME = timedelta(hours=8)
state_lock = RLock()
sessions = {}
connections = {}
sweeper = None


@dataclass
class Participant:
    user_id: int
    name: str
    client_key: str
    hand: bool = False
    camera: bool = False
    microphone: bool = False
    sharing: bool = False
    tokens: float = 120
    updated: float = field(default_factory=monotonic)

    def consume(self, cost):
        now = monotonic()
        self.tokens = min(120, self.tokens + (now - self.updated) * 15)
        self.updated = now
        if self.tokens < cost:
            raise RoomAccessError("Too many updates. Please wait a moment.", 429)
        self.tokens -= cost

    def public(self, sid):
        return {"id": sid, "name": self.name, "hand": self.hand, "camera": self.camera,
                "microphone": self.microphone, "sharing": self.sharing}


@dataclass
class Call:
    room_id: int
    code: str
    expires_at: datetime
    people: dict = field(default_factory=dict)
    messages: list = field(default_factory=list)
    strokes: list = field(default_factory=list)

    @property
    def channel(self):
        return f"meeting:{self.code}"


def now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def emit(call, event, data, *, to=None):
    socketio.emit(f"meeting:{event}", data, namespace=NAMESPACE, to=to or call.channel)


def remove_connection(sid):
    call = connections.pop(sid, None)
    if call:
        call.people.pop(sid, None)
        socketio.server.leave_room(sid, call.channel, namespace=NAMESPACE)
        emit(call, "left", sid)


def close_call(code, message):
    with state_lock:
        call = sessions.pop(code, None)
        if call:
            emit(call, "ended", {"message": message})
            for sid in call.people:
                connections.pop(sid, None)
            socketio.close_room(call.channel, namespace=NAMESPACE)


def end_room_call(room_id):
    """Called under the room write lock when the room is archived or deleted."""
    meeting = db.session.get(RoomMeeting, room_id)
    if meeting:
        code = meeting.code
        db.session.delete(meeting)
        return code
    return None


def revoke_access(room_id, user_id):
    with state_lock:
        for sid, call in list(connections.items()):
            if call.room_id == room_id and call.people[sid].user_id == user_id:
                emit(call, "ended", {"message": "You no longer have access to this room."}, to=sid)
                remove_connection(sid)


def expire_calls():
    global sweeper
    while True:
        socketio.sleep(60)
        with state_lock:
            for code, call in list(sessions.items()):
                if call.expires_at <= now():
                    close_call(code, "This meeting has expired.")
            if not sessions:
                sweeper = None
                return


def can_start(room, role):
    return not room.archived_at and (room.preset == "project" or role in MODERATORS)


def meeting_status(room, member, role):
    meeting = db.session.get(RoomMeeting, room.id)
    if room.archived_at or (meeting and meeting.expires_at <= now()):
        meeting = None
    return {
        "canStart": can_start(room, role),
        "active": {"id": meeting.code, "canEnd": role in MODERATORS or member.user_id == meeting.host_id}
        if meeting else None,
    }


@rooms_bp.post("/<token>/meeting")
def start_meeting(token):
    room, member, role = require_room(token=token)
    if not can_start(room, role):
        raise RoomAccessError("Only room admins can start meetings in this room.", 403)
    meeting = db.session.get(RoomMeeting, room.id)
    previous = None
    if meeting is None:
        meeting = RoomMeeting(room_id=room.id)
        db.session.add(meeting)
    elif meeting.expires_at > now():
        return meeting_status(room, member, role)
    else:
        previous = meeting.code
    meeting.code = token_hex(16)
    meeting.host_id = member.user_id
    meeting.expires_at = now() + LIFETIME
    status = {"canStart": True, "active": {"id": meeting.code, "canEnd": True}}
    room_id = room.id
    db.session.commit()
    if previous:
        close_call(previous, "This meeting has expired.")
    socketio.emit("room:meeting", {}, to=f"workspace:{room_id}")
    return status


@rooms_bp.delete("/<token>/meeting/<code>")
def end_meeting(token, code):
    room, member, role = require_room(token=token)
    meeting = db.session.get(RoomMeeting, room.id)
    if not meeting or meeting.code != code:
        raise RoomAccessError("This meeting has already ended.", 404)
    if meeting.host_id != member.user_id and role not in MODERATORS:
        raise RoomAccessError("Only the host or a room admin can end this meeting.", 403)
    room_id = room.id
    db.session.delete(meeting)
    db.session.commit()
    close_call(code, "The host or a room admin ended this meeting.")
    socketio.emit("room:meeting", {}, to=f"workspace:{room_id}")
    return {"ok": True}


def ice_servers(user_id):
    servers = [{"urls": current_app.config.get("MEETING_STUN_URL") or "stun:stun.l.google.com:19302"}]
    urls = current_app.config.get("MEETING_TURN_URLS", "").split()
    secret = current_app.config.get("MEETING_TURN_SECRET")
    if urls and secret:
        expires = int(datetime.now(timezone.utc).timestamp() + LIFETIME.total_seconds() + 3600)
        username = f"{expires}:{user_id}"
        credential = base64.b64encode(hmac.digest(secret.encode(), username.encode(), hashlib.sha1)).decode()
        servers.append({"urls": urls, "username": username, "credential": credential})
    return servers


def reply(handler):
    @wraps(handler)
    def wrapped(payload=None):
        try:
            if not isinstance(payload, dict):
                raise RoomAccessError("Invalid meeting update.")
            return {"ok": True, **(handler(payload) or {})}
        except RoomAccessError as error:
            db.session.rollback()
            return {"ok": False, "error": str(error), "status": error.status}
    return wrapped


@reply
def join(payload):
    global sweeper
    token, code, client_key = (payload.get(key) for key in ("token", "id", "clientKey"))
    if (not isinstance(token, str) or len(token) != 6 or not isinstance(code, str) or len(code) != 32
            or not isinstance(client_key, str) or len(client_key) != 32
            or any(character not in "0123456789abcdef" for character in client_key)):
        raise RoomAccessError("This meeting is unavailable.", 404)
    # Serialize admission with room removal and meeting replacement.
    room, member, _ = require_room(token=token, writing=True)
    meeting = db.session.get(RoomMeeting, room.id)
    if not meeting or meeting.code != code or meeting.expires_at <= now():
        raise RoomAccessError("This meeting has ended.", 404)
    user = session_user()
    sid = request.sid
    with state_lock:
        call = sessions.get(code)
        if call is None:
            call = sessions[code] = Call(room.id, code, meeting.expires_at)
            if sweeper is None and not current_app.testing:
                sweeper = socketio.start_background_task(expire_calls)
        for peer, participant in list(call.people.items()):
            if peer != sid and participant.user_id == member.user_id and participant.client_key == client_key:
                remove_connection(peer)
        if sid not in call.people and len(call.people) >= PARTICIPANT_LIMIT:
            raise RoomAccessError(f"This meeting has reached its {PARTICIPANT_LIMIT}-person limit.", 409)
        if connections.get(sid) is not call:
            remove_connection(sid)
            participant = Participant(member.user_id, user.name, client_key)
            call.people[sid] = participant
            connections[sid] = call
            join_room(call.channel)
            socketio.emit("meeting:person", participant.public(sid), namespace=NAMESPACE,
                          to=call.channel, skip_sid=sid)
        return {"self": sid, "people": [person.public(peer) for peer, person in call.people.items()],
                "messages": list(call.messages), "strokes": list(call.strokes), "iceServers": ice_servers(member.user_id)}


def in_call(cost):
    def decorate(handler):
        @reply
        def wrapped(payload):
            with state_lock:
                call = connections.get(request.sid)
                if not call or call.expires_at <= now():
                    raise RoomAccessError("Join the meeting first.", 403)
                person = call.people[request.sid]
                person.consume(cost)
                return handler(call, person, payload)
        return wrapped
    return decorate


@in_call(1)
def signal(call, _person, payload):
    target = payload.get("to")
    if not isinstance(target, str) or target == request.sid or target not in call.people:
        return
    description = payload.get("description")
    candidate = payload.get("candidate")
    if isinstance(description, dict) and description.get("type") in ("offer", "answer"):
        sdp = description.get("sdp")
        if not isinstance(sdp, str) or len(sdp) > 16000:
            raise RoomAccessError("Invalid media description.")
        signal_data = {"description": {"type": description["type"], "sdp": sdp}}
    elif isinstance(candidate, dict):
        raw, index, mid = (candidate.get(key) for key in ("candidate", "sdpMLineIndex", "sdpMid"))
        if (not isinstance(raw, str) or len(raw) > 1024 or
                not (mid is None or isinstance(mid, str) and len(mid) <= 20) or
                not (index is None or type(index) is int and 0 <= index <= 8)):
            raise RoomAccessError("Invalid media candidate.")
        signal_data = {"candidate": {"candidate": raw, "sdpMLineIndex": index, "sdpMid": mid}}
    else:
        raise RoomAccessError("Invalid media update.")
    emit(call, "signal", {"from": request.sid, **signal_data}, to=target)


@in_call(4)
def status(call, person, payload):
    for key in ("hand", "camera", "microphone", "sharing"):
        if type(payload.get(key)) is bool:
            setattr(person, key, payload[key])
    emit(call, "person", person.public(request.sid))


@in_call(10)
def chat(call, person, payload):
    body = payload.get("body")
    if not isinstance(body, str) or not 1 <= len(body.strip()) <= 1000:
        raise RoomAccessError("Enter a message between 1 and 1,000 characters.")
    message = {"id": token_hex(8), "name": person.name, "body": body.strip(), "time": now().isoformat() + "Z"}
    call.messages.append(message)
    del call.messages[:-100]
    emit(call, "chat", message)


@in_call(4)
def stroke(call, _person, payload):
    color, points = payload.get("color"), payload.get("points")
    if (not isinstance(color, str) or color not in PALETTE or not isinstance(points, list) or
            not 1 <= len(points) <= 240 or any(not isinstance(point, list) or len(point) != 2 or
                any(type(value) is not int or not 0 <= value <= 1000 for value in point) for point in points)):
        raise RoomAccessError("Invalid whiteboard stroke.")
    if len(call.strokes) >= 400:
        raise RoomAccessError("This board is full. Clear it to keep drawing.")
    drawing = {"id": token_hex(8), "author": request.sid, "color": color, "points": points}
    call.strokes.append(drawing)
    emit(call, "stroke", drawing)


@in_call(10)
def clear_board(call, _person, _payload):
    call.strokes.clear()
    emit(call, "cleared", {})


def disconnect(*_args):
    with state_lock:
        remove_connection(request.sid)


def register_meeting_events():
    for name, handler in {"connect": connect, "disconnect": disconnect, "meeting:join": join,
                          "meeting:signal": signal, "meeting:status": status, "meeting:chat": chat,
                          "meeting:stroke": stroke, "meeting:clear": clear_board}.items():
        socketio.on_event(name, handler, namespace=NAMESPACE)
