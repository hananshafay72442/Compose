from flask_socketio import join_room, leave_room
from flask_wtf.csrf import ValidationError, validate_csrf

from ..extensions import socketio
from .services import MessagingError, require_group


def channel(room_id, group_id):
    return f"messaging:room:{room_id}:group:{group_id}"


def changed(room_id, group_id, *, notify_workspace=True):
    # Sockets carry invalidation signals only. Fetching message bodies and files
    # always checks the current HTTP session, membership and permissions again.
    socketio.emit("msg:changed", {"roomId": room_id, "groupId": group_id},
                  to=channel(room_id, group_id))
    if notify_workspace:
        socketio.emit("room:changed", {"area": "messaging"}, to=f"workspace:{room_id}")


def room_changed(room_id):
    socketio.emit("room:changed", {"area": "workspace"}, to=f"workspace:{room_id}")
    from sqlalchemy import select
    from ..extensions import db
    from ..models import RoomGroup
    for group_id in db.session.scalars(select(RoomGroup.id).where(RoomGroup.room_id == room_id)):
        changed(room_id, group_id, notify_workspace=False)


def revoke_room_access(room_id, user_id):
    from sqlalchemy import select
    from ..extensions import db
    from ..models import RoomGroup
    rooms = [f"workspace:{room_id}", f"whiteboard:{room_id}", *[
        channel(room_id, group_id) for group_id in db.session.scalars(
            select(RoomGroup.id).where(RoomGroup.room_id == room_id))
    ]]
    # Ask the removed member's client to refresh before evicting its sockets.
    socketio.emit("room:changed", {"area": "workspace"}, to=f"user:{user_id}")
    for sid, _ in list(socketio.server.manager.get_participants("/", f"user:{user_id}")):
        for name in rooms:
            socketio.server.leave_room(sid, name, namespace="/")
    from ..whiteboard.events import revoke_access
    revoke_access(room_id, user_id)
    from ..rooms.meetings import revoke_access as revoke_meeting_access
    revoke_meeting_access(room_id, user_id)


def connect(auth=None):
    if not isinstance(auth, dict) or not isinstance(auth.get("csrfToken"), str):
        return False
    try:
        validate_csrf(auth["csrfToken"])
    except ValidationError:
        return False
    from ..auth.services import session_user
    user = session_user()
    if user is None:
        return False
    join_room(f"user:{user.id}")


def join(payload):
    try:
        if not isinstance(payload, dict):
            raise MessagingError("Invalid group.")
        room_id, group_id = payload.get("roomId"), payload.get("groupId")
        if any(type(value) is not int or not 0 < value <= 2147483647 for value in (room_id, group_id)):
            raise MessagingError("Invalid group.")
        require_group(room_id, group_id)
        join_room(channel(room_id, group_id))
        return {"ok": True}
    except MessagingError as error:
        return {"ok": False, "error": str(error)}


def leave(payload):
    if isinstance(payload, dict):
        room_id, group_id = payload.get("roomId"), payload.get("groupId")
        if type(room_id) is int and type(group_id) is int:
            leave_room(channel(room_id, group_id))
    return {"ok": True}


def register_socket_events():
    socketio.on_event("connect", connect)
    socketio.on_event("msg:join", join)
    socketio.on_event("msg:leave", leave)
    socketio.on_event("room:join", join_workspace)


def join_workspace(payload):
    from ..rooms.permissions import require_room
    try:
        if not isinstance(payload, dict) or not isinstance(payload.get("token"), str):
            raise MessagingError("Invalid room.")
        room, _, _ = require_room(token=payload["token"])
        join_room(f"workspace:{room.id}")
        return {"ok": True}
    except MessagingError as error:
        return {"ok": False, "error": str(error)}
