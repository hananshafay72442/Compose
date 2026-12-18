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
from .meeting_turn import managed_turn_servers
from .permissions import MODERATORS, RoomAccessError, require_room
from .whiteboards import find_board
from .permission_policy import is_suspended
from ..auth.services import session_user
from ..extensions import db, socketio
from ..messaging.events import connect
from ..models.meetings import RoomMeeting
from ..notifications.room_alerts import invalidate, meeting_alerts
from ..whiteboard.events import action_key, normalize

NAMESPACE = "/meetings"
PARTICIPANT_LIMIT = 8
REJOIN_SECONDS = 12
BOARD_ACTION_LIMIT = 800
BOARD_POINT_LIMIT = 25_000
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
    avatar: str | None
    peer_id: str
    interrupted: bool = False
    preview_at: float = 0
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

    def public(self):
        return {"id": self.peer_id, "reconnecting": self.interrupted, "userId": self.user_id,
                "name": self.name, "avatar": self.avatar,
                "hand": self.hand, "camera": self.camera,
                "microphone": self.microphone, "sharing": self.sharing}


@dataclass
class Call:
    room_id: int
    code: str
    expires_at: datetime
    people: dict = field(default_factory=dict)
    messages: list = field(default_factory=list)
    actions: dict = field(default_factory=dict)
    objects: dict = field(default_factory=dict)
    next_object: int = 1
    board_generation: str = field(default_factory=lambda: token_hex(8))
    point_count: int = 0
    presentation: dict | None = None

    @property
    def channel(self):
        return f"meeting:{self.code}"

    @property
    def board_channel(self):
        return f"{self.channel}:board"


def now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def emit(call, event, data, *, to=None):
    socketio.emit(f"meeting:{event}", data, namespace=NAMESPACE, to=to or call.channel)


def board_event(call, event, data, *, skip_sid=None):
    socketio.emit(f"board:{event}", data, namespace=NAMESPACE, to=call.board_channel, skip_sid=skip_sid)


def detach_socket(call, sid):
    socketio.server.leave_room(sid, call.channel, namespace=NAMESPACE)
    socketio.server.leave_room(sid, call.board_channel, namespace=NAMESPACE)
    board_event(call, "peer-left", {"peer": sid})


def remove_connection(sid):
    call = connections.pop(sid, None)
    if call:
        person = call.people.pop(sid)
        if not person.interrupted:
            detach_socket(call, sid)
        if call.presentation and call.presentation["presenter"] == person.peer_id:
            set_presentation(call, None)
        emit(call, "left", person.peer_id)
        if not call.people:
            return call
        if all(other.user_id != person.user_id for other in call.people.values()):
            socketio.emit("room:meeting", {"roster": True}, to=f"workspace:{call.room_id}")


def end_if_empty(call):
    """Recheck the roster after taking the same database lock as join."""
    if call is None:
        return
    # Never wait for a database lock under state_lock. Another tab may have
    # joined, or a new meeting may have replaced this one in the meantime.
    meeting = db.session.get(RoomMeeting, call.room_id, with_for_update=True, populate_existing=True)
    with state_lock:
        empty = sessions.get(call.code) is call and not call.people
    if not empty or not meeting or meeting.code != call.code:
        db.session.rollback()
        return
    db.session.delete(meeting)
    db.session.commit()
    close_call(call.code, "The last participant left the meeting.")
    socketio.emit("room:meeting", {}, to=f"workspace:{call.room_id}")


def set_presentation(call, presentation):
    call.presentation = presentation
    emit(call, "presentation", {"presentation": presentation})


def stop_board_presentation(room_id, board_id=None):
    with state_lock:
        for call in sessions.values():
            current = call.presentation
            if (call.room_id == room_id and current and current["view"] == "saved"
                    and (board_id is None or current["boardId"] == board_id)):
                set_presentation(call, None)


def close_call(code, message):
    with state_lock:
        call = sessions.pop(code, None)
        if call:
            emit(call, "ended", {"message": message})
            for sid in call.people:
                connections.pop(sid, None)
            socketio.close_room(call.board_channel, namespace=NAMESPACE)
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
    emptied = []
    with state_lock:
        for sid, call in list(connections.items()):
            if call.room_id == room_id and call.people[sid].user_id == user_id:
                emit(call, "ended", {"message": "You no longer have access to this room."}, to=sid)
                if remove_connection(sid):
                    emptied.append(call)
    for call in emptied:
        end_if_empty(call)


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
    suspended = is_suspended(room, member, role)
    active = None
    if meeting:
        # Resolve profiles against the room's existing member list on the client.
        # Tabs and reconnects keep a single entry. Never send peer IDs or device state.
        with state_lock:
            call = sessions.get(meeting.code)
            participants = sorted({person.user_id for person in call.people.values()}) if call and not suspended else []
        active = {
            "id": meeting.code,
            "canEnd": not suspended and (role in MODERATORS or member.user_id == meeting.host_id),
            "participantIds": participants,
        }
    return {"canStart": can_start(room, role) and not suspended, "active": active}


@rooms_bp.post("/<token>/meeting")
def start_meeting(token):
    room, member, role = require_room(token=token)
    if not can_start(room, role):
        raise RoomAccessError("Only room admins can start meetings in this room.", 403)
    meeting = db.session.get(RoomMeeting, room.id, with_for_update=True)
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
    status = {"canStart": True, "active": {"id": meeting.code, "canEnd": True, "participantIds": []}}
    room_id = room.id
    recipients = meeting_alerts(room, member.user_id, meeting.code)
    db.session.commit()
    invalidate(recipients)
    if previous:
        close_call(previous, "This meeting has expired.")
    socketio.emit("room:meeting", {}, to=f"workspace:{room_id}")
    return status


@rooms_bp.delete("/<token>/meeting/<code>")
def end_meeting(token, code):
    room, member, role = require_room(token=token)
    meeting = db.session.get(RoomMeeting, room.id, with_for_update=True)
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
    ttl = int(LIFETIME.total_seconds()) + 3600
    if urls and secret:
        expires = int(datetime.now(timezone.utc).timestamp()) + ttl
        username = f"{expires}:{user_id}"
        credential = base64.b64encode(hmac.digest(secret.encode(), username.encode(), hashlib.sha1)).decode()
        servers.append({"urls": urls, "username": username, "credential": credential})
    servers.extend(managed_turn_servers(ttl))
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
    meeting = db.session.get(RoomMeeting, room.id, with_for_update=True, populate_existing=True)
    if not meeting or meeting.code != code or meeting.expires_at <= now():
        raise RoomAccessError("This meeting has ended.", 404)
    user_id = member.user_id
    user = session_user()
    sid = request.sid
    with state_lock:
        call = sessions.get(code)
        if call is None:
            call = sessions[code] = Call(room.id, code, meeting.expires_at)
            if sweeper is None and not current_app.testing:
                sweeper = socketio.start_background_task(expire_calls)
        # Socket IDs change after a transport interruption. Only the original
        # authenticated tab can resume the public ID used for WebRTC and pins.
        resumed = None
        for peer, participant in list(call.people.items()):
            if peer == sid or participant.user_id != user_id or participant.client_key != client_key:
                continue
            if payload.get("resumeId") != participant.peer_id:
                remove_connection(peer)
                continue
            resumed = call.people.pop(peer)
            connections.pop(peer, None)
            if not resumed.interrupted:
                detach_socket(call, peer)
            resumed.interrupted = False
        if sid not in call.people and len(call.people) >= PARTICIPANT_LIMIT:
            raise RoomAccessError(f"This meeting has reached its {PARTICIPANT_LIMIT}-person limit.", 409)
        if connections.get(sid) is not call:
            remove_connection(sid)
            new_member = not resumed and all(person.user_id != user_id for person in call.people.values())
            participant = resumed or Participant(user_id, user.name, client_key, user.avatar, sid)
            call.people[sid] = participant
            connections[sid] = call
            join_room(call.channel)
            socketio.emit("meeting:person", participant.public(), namespace=NAMESPACE,
                          to=call.channel, skip_sid=sid)
            if new_member:
                socketio.emit("room:meeting", {"roster": True}, to=f"workspace:{call.room_id}")

    # Admission is complete. Release the room row and call locks before requesting credentials.
    db.session.rollback()
    servers = ice_servers(user_id)
    with state_lock:
        if connections.get(sid) is not call or call.expires_at <= now():
            raise RoomAccessError("This meeting is no longer available.", 409)
        socketio.emit("board:available", {}, namespace=NAMESPACE, to=sid)
        return {"self": call.people[sid].peer_id, "people": [person.public() for person in call.people.values()],
                "messages": list(call.messages), "presentation": call.presentation,
                "iceServers": servers}


def in_call(cost):
    def decorate(handler):
        @reply
        def wrapped(payload):
            with state_lock:
                call = connections.get(request.sid)
                if not call or call.expires_at <= now() or call.people[request.sid].interrupted:
                    raise RoomAccessError("Join the meeting first.", 403)
                person = call.people[request.sid]
                person.consume(cost)
                return handler(call, person, payload)
        return wrapped
    return decorate


@in_call(1)
def signal(call, person, payload):
    target = payload.get("to")
    if not isinstance(target, str) or target == person.peer_id:
        return
    recipient = next((sid for sid, peer in call.people.items()
                      if peer.peer_id == target and not peer.interrupted), None)
    if not recipient:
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
        username = candidate.get("usernameFragment")
        if (not isinstance(raw, str) or len(raw) > 1024 or
                not (mid is None or isinstance(mid, str) and len(mid) <= 20) or
                not (index is None or type(index) is int and 0 <= index <= 8) or
                not (username is None or isinstance(username, str) and len(username) <= 256)):
            raise RoomAccessError("Invalid media candidate.")
        signal_data = {"candidate": {"candidate": raw, "sdpMLineIndex": index, "sdpMid": mid,
                                     "usernameFragment": username}}
    else:
        raise RoomAccessError("Invalid media update.")
    emit(call, "signal", {"from": person.peer_id, **signal_data}, to=recipient)


@in_call(4)
def status(call, person, payload):
    for key in ("hand", "camera", "microphone", "sharing"):
        if type(payload.get(key)) is bool:
            setattr(person, key, payload[key])
    emit(call, "person", person.public())


@in_call(10)
def chat(call, person, payload):
    body = payload.get("body")
    if not isinstance(body, str) or not 1 <= len(body.strip()) <= 1000:
        raise RoomAccessError("Enter a message between 1 and 1,000 characters.")
    message = {"id": token_hex(8), "userId": person.user_id, "name": person.name, "avatar": person.avatar,
               "body": body.strip(), "time": now().isoformat() + "Z"}
    call.messages.append(message)
    del call.messages[:-100]
    emit(call, "chat", message)


@in_call(10)
def present(call, person, payload):
    view = payload.get("view")
    current = call.presentation
    if current and current["presenter"] != person.peer_id:
        raise RoomAccessError("Someone is already presenting a board.", 409)
    if view is None:
        if current:
            set_presentation(call, None)
        return
    if view not in ("sketch", "saved", "visual"):
        raise RoomAccessError("Choose a board to present.")
    board_id = None
    if view == "saved":
        # Admission is locked separately. Validate without taking a room write
        # lock while holding the call lock.
        room, _, _ = require_room(room_id=call.room_id, writing=True, lock=False)
        if not room.whiteboard_enabled:
            raise RoomAccessError("Whiteboard is disabled in this room.", 403)
        board_id = find_board(room, payload.get("boardId")).id
    set_presentation(call, {"id": token_hex(8), "presenter": person.peer_id, "name": person.name,
                            "view": view, "boardId": board_id})


def board_input(call, payload):
    if payload.get("generation") != call.board_generation:
        raise RoomAccessError("The meeting board was cleared. Try your edit again.", 409)


def board_element(call, raw):
    element = normalize(raw)
    for target in element.get("targets", ()):
        item = call.objects.get(target)
        if item is None or (element["tool"] == "move" and
                            (not item["active"] or item["tool"] in {"move", "eraser", "stroke-erase"})):
            raise RoomAccessError("Some selected objects are no longer available.", 409)
    return element


@in_call(5)
def open_board(call, _person, _payload):
    join_room(call.board_channel)
    return {"board": {"title": "Meeting whiteboard", "generation": call.board_generation,
                      "elements": [dict(element) for element in call.objects.values()]}}


@in_call(4)
def commit_board(call, person, payload):
    board_input(call, payload)
    key = action_key(payload.get("key"))
    previous = call.actions.get(key)
    if previous is not None:
        author, object_id = previous
        if author != person.user_id:
            raise RoomAccessError("This action belongs to another participant.", 403)
        return {"element": dict(call.objects[object_id])}

    element = board_element(call, payload.get("element"))
    size = len(element["points"]) + len(element.get("targets", ()))
    if element["tool"] == "sketch":
        size = sum(len(part["points"]) for part in element["parts"])
    if len(call.objects) >= BOARD_ACTION_LIMIT or call.point_count + size > BOARD_POINT_LIMIT:
        raise RoomAccessError("This board is full. Clear it to keep drawing.")
    object_id = call.next_object
    call.next_object += 1
    call.point_count += size
    element.update(id=object_id, active=True)
    call.actions[key] = person.user_id, object_id
    call.objects[object_id] = element
    result = dict(element)
    board_event(call, "change", {"element": result, "key": key, "peer": request.sid})
    return {"element": result}


@in_call(4)
def board_history(call, person, payload):
    board_input(call, payload)
    if type(payload.get("active")) is not bool:
        raise RoomAccessError("Invalid history action.")
    previous = call.actions.get(action_key(payload.get("key")))
    if previous is None or previous[0] != person.user_id:
        raise RoomAccessError("Drawing action not found.", 404)
    element = call.objects[previous[1]]
    element["active"] = payload["active"]
    result = dict(element)
    board_event(call, "change", {"element": result})
    return {"element": result}


@in_call(0.4)
def board_preview(call, person, payload):
    if payload.get("generation") != call.board_generation:
        return
    key = action_key(payload.get("key"))
    raw = payload.get("element")
    moment = monotonic()
    if moment - person.preview_at < .05 and raw is not None:
        return
    person.preview_at = moment
    element = board_element(call, raw) if raw is not None else None
    board_event(call, "preview", {"peer": request.sid, "key": key, "element": element}, skip_sid=request.sid)


@in_call(10)
def clear_board(call, _person, payload):
    board_input(call, payload)
    call.actions.clear()
    call.objects.clear()
    call.point_count = 0
    call.board_generation = token_hex(8)
    board_event(call, "cleared", {"generation": call.board_generation})


def expire_interruption(app, sid, call):
    socketio.sleep(REJOIN_SECONDS)
    with state_lock:
        if connections.get(sid) is not call or not call.people[sid].interrupted:
            return
        empty = remove_connection(sid)
    if empty:
        with app.app_context():
            end_if_empty(empty)


def disconnect(reason=None):
    with state_lock:
        sid = request.sid
        call = connections.get(sid)
        if call and reason in ("transport close", "transport error", "ping timeout"):
            person = call.people[sid]
            person.interrupted = True
            board_event(call, "peer-left", {"peer": sid})
            emit(call, "person", person.public())
            socketio.start_background_task(expire_interruption, current_app._get_current_object(), sid, call)
            return
        empty = remove_connection(sid)
    end_if_empty(empty)


def register_meeting_events():
    for name, handler in {"connect": connect, "disconnect": disconnect, "meeting:join": join,
                          "meeting:signal": signal, "meeting:status": status, "meeting:chat": chat,
                          "meeting:present": present,
                          "board:join": open_board, "board:commit": commit_board, "board:history": board_history,
                          "board:preview": board_preview, "board:clear": clear_board}.items():
        socketio.on_event(name, handler, namespace=NAMESPACE)
