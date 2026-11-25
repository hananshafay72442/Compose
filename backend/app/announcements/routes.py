from flask import Blueprint, request

from .services import create_announcement, get_announcements, delete_announcement
from ..rooms.permissions import require_room, RoomAccessError
from ..rooms.permissions import MODERATORS
from ..extensions import db
from ..models import Announcements
from ..models.messaging import utc_now
from .services import announcement_data

announcement_bp = Blueprint("announcements", __name__)


@announcement_bp.errorhandler(RoomAccessError)
def access_error(error):
    return {"error": str(error)}, error.status


@announcement_bp.after_request
def no_cache(response):
    response.headers["Cache-Control"] = "private, no-store"
    return response


@announcement_bp.post("/api/rooms/<int:room_id>/announcements")
def receive_data(room_id):
    room, member, role = require_room(room_id=room_id)
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return {"error": "Send a JSON object."}, 400
    return create_announcement(
        title=data.get("title"), announcement=data.get("announcement"),
        room_id=room.id, creator_id=member.user_id,
    )


@announcement_bp.get("/api/rooms/<int:room_id>/announcements")
def list_announcements(room_id):
    room, member, role = require_room(room_id=room_id)
    return get_announcements(room.id, member.user_id, role)


@announcement_bp.delete("/api/rooms/<int:room_id>/announcements/<int:announcement_id>")
def remove_announcement(room_id, announcement_id):
    room, member, role = require_room(room_id=room_id)
    return delete_announcement(room.id, announcement_id, member.user_id, role)


@announcement_bp.patch("/api/rooms/<int:room_id>/announcements/<int:announcement_id>/pin")
def pin_announcement(room_id, announcement_id):
    room, member, role = require_room(room_id=room_id)
    row = db.session.get(Announcements, announcement_id) if 0 < announcement_id <= 2147483647 else None
    if row is None or row.room_id != room.id:
        raise RoomAccessError("Announcement not found.", 404)
    if row.creator_id != member.user_id and role not in MODERATORS:
        raise RoomAccessError("Only the author or a room admin can pin this announcement.", 403)
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or type(data.get("pinned")) is not bool:
        raise RoomAccessError("Choose whether to pin this announcement.")
    row.pinned_at = utc_now() if data["pinned"] else None
    db.session.commit()
    return announcement_data(row, member.user_id, role)
