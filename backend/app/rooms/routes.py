from flask import g, request, session
import re
from sqlalchemy import select

from . import rooms_bp
from .forms import CreateRoomForm
from .types import validate_avatar
from .moderation_services import access_request
from .permissions import RoomAccessError
from .services import create_room, join_room, list_rooms, room_data
from .settings import permission_updates
from ..extensions import db
from ..models import Room, RoomAccessRequest, RoomMember, User


@rooms_bp.before_request
def require_user():
    user_id = session.get("user_id")
    g.user = db.session.get(User, user_id) if user_id is not None else None
    if g.user is None:
        return {"error": "Please sign in to use rooms."}, 401


@rooms_bp.after_request
def prevent_caching(response):
    response.headers["Cache-Control"] = "no-store"
    return response


def text_payload(fields):
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return None, ({"error": "Send a JSON object."}, 400)
    for field in fields:
        if not isinstance(payload.get(field, ""), str):
            return None, ({"error": f"The {field} field must be text."}, 400)
        payload[field] = payload.get(field, "").strip()
    return payload, None


def form_error(form):
    return {"error": " ".join(
        f"{field}: {message}" for field, messages in form.errors.items() for message in messages
    )}, 400


@rooms_bp.get("")
def get_rooms():
    return {"rooms": list_rooms(g.user.id)}


@rooms_bp.post("")
def post_room():
    payload, error = text_payload(("roomName", "description", "preset"))
    if error:
        return error
    payload["preset"] = payload["preset"] or "university"
    form = CreateRoomForm(data=payload)
    if not form.validate():
        return form_error(form)
    settings = permission_updates(payload.get("settings", {}))
    avatar = validate_avatar(payload.get("avatar"))
    try:
        room = create_room(g.user.id, form.roomName.data, form.description.data, form.preset.data,
                           avatar, settings=settings)
    except RuntimeError as error:
        return {"error": str(error)}, 503
    return room_data(room, g.user.id), 201


@rooms_bp.post("/join")
def post_join():
    payload, error = text_payload(("token",))
    if error:
        return error
    code = payload.get("token", "").strip()
    if not re.fullmatch(r"(?:[0-9]{6}|[A-Fa-f0-9]{16})", code):
        raise RoomAccessError("Enter the invitation code shared by your room.")
    # Serialize joining with owner succession when the current owner deletes their account.
    condition = Room.token == code if len(code) == 6 else Room.invite_code == code.lower()
    room = db.session.scalar(select(Room).where(condition).with_for_update())
    if room is None:
        return {"error": "Room not found. Check the token and try again."}, 404
    if db.session.get(RoomMember, (room.id, g.user.id), with_for_update=True):
        return room_data(room, g.user.id)
    if len(code) == 6 and room.invite_code:
        raise RoomAccessError("This invitation expired. Ask a room admin for the current code.", 404)
    if not room.allow_joining or room.archived_at is not None:
        raise RoomAccessError("This room is not accepting new members.", 403)
    existing = access_request(room.id, g.user.id)
    if existing and existing.status in {"rejected", "removed"}:
        raise RoomAccessError(existing.reason or "A room admin declined access.", 403)
    if room.require_join_approval:
        if existing is None:
            db.session.add(RoomAccessRequest(room_id=room.id, user_id=g.user.id))
            db.session.commit()
        return {"status": "pending", "message": "Your request is waiting for a room admin."}, 202
    if existing:
        db.session.delete(existing)
    join_room(room, g.user.id)
    from ..messaging.events import room_changed
    room_changed(room.id)
    return room_data(room, g.user.id)


@rooms_bp.get("/<token>")
def get_room(token):
    room = db.session.scalar(select(Room).where(Room.token == token))
    if room is None or db.session.get(RoomMember, (room.id, g.user.id)) is None:
        return {"error": "Room not found, or you have not joined it yet."}, 404
    return room_data(room, g.user.id)
