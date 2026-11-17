from flask import session
from sqlalchemy import select

from ..extensions import db
from ..models import Room, RoomGroup, RoomMember, User

MODERATORS = {"owner", "admin"}
MODES = {"all", "admins", "disabled"}


class RoomAccessError(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


def require_room(*, room_id=None, token=None):
    user_id = session.get("user_id")
    user = db.session.get(User, user_id) if user_id else None
    if user is None:
        raise RoomAccessError("Please sign in to use rooms.", 401)
    room = db.session.get(Room, room_id) if room_id else db.session.scalar(
        select(Room).where(Room.token == token))
    member = db.session.get(RoomMember, (room.id, user.id)) if room else None
    if member is None:
        raise RoomAccessError("Room not found, or you have not joined it yet.", 404)
    role = "owner" if room.owner_id == user.id else member.role
    return room, member, role


def require_admin(role):
    if role not in MODERATORS:
        raise RoomAccessError("Only room admins can change these settings.", 403)


def require_group(room_id, group_id, *, writing=False, uploading=False):
    if any(type(value) is not int or not 0 < value <= 2147483647 for value in (room_id, group_id)):
        raise RoomAccessError("Group not found.", 404)
    room, member, role = require_room(room_id=room_id)
    group = db.session.get(RoomGroup, group_id)
    if group is None or group.room_id != room.id:
        raise RoomAccessError("Group not found.", 404)
    if writing:
        for mode in (room.messaging_mode, group.messaging_mode):
            if mode == "disabled" or (mode == "admins" and role not in MODERATORS):
                raise RoomAccessError("Messaging is restricted in this group.", 403)
        if not member.can_message:
            raise RoomAccessError("Your messaging access has been restricted.", 403)
        if uploading and not room.allow_uploads:
            raise RoomAccessError("File sharing is disabled in this room.", 403)
    return room, member, role, group


