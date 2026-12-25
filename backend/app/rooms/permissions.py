from flask import request
from sqlalchemy import select

from ..extensions import db
from ..models import Room, RoomGroup, RoomMember
from ..auth.services import session_user

from .permission_policy import MODERATORS, mode_allows, room_permission, is_suspended
MODES = {"all", "admins", "disabled"}


class RoomAccessError(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


def require_room(*, room_id=None, token=None, writing=None, allow_archived=False, lock=True, allow_suspended=False):
    user = session_user()
    if user is None:
        raise RoomAccessError("Please sign in to use rooms.", 401)
    if writing is None:
        writing = request.method in {"POST", "PUT", "PATCH", "DELETE"}
    query = select(Room).where(Room.id == room_id if room_id else Room.token == token)
    lock = lock and writing
    if lock:
        query = query.with_for_update().execution_options(populate_existing=True)
    room = db.session.scalar(query)
    member = db.session.get(RoomMember, (room.id, user.id), with_for_update=lock,
                            populate_existing=lock) if room else None
    if member is None:
        raise RoomAccessError("Room not found, or you have not joined it yet.", 404)
    if writing and room.archived_at is not None and not allow_archived:
        raise RoomAccessError("This room is archived and read-only.", 403)
    role = "owner" if room.owner_id == user.id else member.role
    if writing and not allow_suspended and is_suspended(room, member, role):
        raise RoomAccessError("Your room participation is temporarily suspended.", 403)
    return room, member, role


def require_admin(role):
    if role not in MODERATORS:
        raise RoomAccessError("Only room admins can change these settings.", 403)


def require_group(room_id, group_id, *, writing=False, uploading=False, allow_archived=False, lock=True):
    if any(type(value) is not int or not 0 < value <= 2147483647 for value in (room_id, group_id)):
        raise RoomAccessError("Group not found.", 404)
    room, member, role = require_room(room_id=room_id, allow_archived=allow_archived, lock=lock)
    group = db.session.get(RoomGroup, group_id)
    if group is None or group.room_id != room.id:
        raise RoomAccessError("Group not found.", 404)
    if writing:
        check_group_write(room, group, member, role, uploading=uploading)
    return room, member, role, group


def general_group_id(room_id):
    # Room creation and the legacy backfill both insert General before any other group.
    return db.session.scalar(select(RoomGroup.id).where(
        RoomGroup.room_id == room_id).order_by(RoomGroup.id).limit(1))


def check_group_write(room, group, member, role, *, uploading=False):
    if room.archived_at is not None:
        raise RoomAccessError("This room is archived and read-only.", 403)
    if is_suspended(room, member, role):
        raise RoomAccessError("Your room participation is temporarily suspended.", 403)
    restricted_by_mode = not all(mode_allows(mode, role) for mode in (room.messaging_mode, group.messaging_mode))
    if (not room_permission(room, role, "restricted_messages", member=member,
                            group_mode=group.messaging_mode) and group.id != general_group_id(room.id)):
        if restricted_by_mode:
            raise RoomAccessError("Messaging is restricted in this group.", 403)
        raise RoomAccessError("Your messaging access has been restricted.", 403)
    if uploading and not room_permission(room, role, "upload_files", member=member):
        raise RoomAccessError("File sharing is disabled in this room.", 403)


