from flask import Blueprint, request

from .services import create_announcement, get_announcements
from ..rooms.permissions import require_room, RoomAccessError
from .services import (
    create_announcement,
    get_announcements,
    delete_announcement,
)

announcement_bp = Blueprint("announcements", __name__)


@announcement_bp.errorhandler(RoomAccessError)
def access_error(error):
    return {"error": str(error)}, error.status


@announcement_bp.post("/api/rooms/<int:room_id>/announcements")
def receive_data(room_id):
    room, member, role = require_room(room_id=room_id)

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return {"error": "Send a JSON object."}, 400

    return create_announcement(
        title=data.get("title"),
        announcement=data.get("announcement"),
        room_id=room.id,
        creator_id=member.user_id,
    )


@announcement_bp.get("/api/rooms/<int:room_id>/announcements")
def list_announcements(room_id):
    room, member, role = require_room(room_id=room_id)

    return get_announcements(room.id, member.user_id, role)

@announcement_bp.delete(
    "/api/rooms/<int:room_id>/announcements/<int:announcement_id>"
)
def remove_announcement(room_id, announcement_id):
    room, member, role = require_room(room_id=room_id)

    return delete_announcement(
        room.id,
        announcement_id,
        member.user_id,
        role,
    )