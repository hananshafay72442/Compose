from flask import Blueprint, request

from .services import create_announcement, get_announcements
from ..rooms.permissions import require_room, RoomAccessError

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

    return get_announcements(room.id)