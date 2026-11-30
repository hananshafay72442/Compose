from .types import ROOM_PRESETS, validate_avatar
from flask import request
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from . import rooms_bp
from .permissions import (MODES, MODERATORS, RoomAccessError as MessagingError,
                          require_admin, require_room)
from .services import room_data
from .moderation_services import MEBIBYTE, reason_text, record_action
from ..extensions import db, socketio
from ..messaging.events import changed, room_changed
from ..models import Room, RoomGroup, RoomMember, User
from ..models.messaging import MessageAttachment, RoomMessage


@rooms_bp.errorhandler(MessagingError)
def workspace_error(error):
    db.session.rollback()
    return {"error": str(error)}, error.status


def group_data(group):
    return {"id": group.id, "name": group.name, "messagingMode": group.messaging_mode}


def conversation_previews(room_id):
    from .work_sources import resolve_source
    room = db.session.get(Room, room_id)
    def shared_title(message):
        linked = resolve_source(room, message.work_source) if message.kind == 'share' else None
        return f"Shared {linked['kind']}: {linked['title']}" if linked else 'Shared item unavailable' if message.kind == 'share' else ''
    latest = select(func.max(RoomMessage.id)).where(
        RoomMessage.room_id == room_id, RoomMessage.deleted_at.is_(None),
        RoomMessage.review_status == "published",
    ).group_by(RoomMessage.group_id)
    rows = db.session.execute(select(
        RoomMessage, User.name, MessageAttachment.original_name
    ).join(User, User.id == RoomMessage.sender_id).outerjoin(
        MessageAttachment, MessageAttachment.message_id == RoomMessage.id
    ).where(RoomMessage.id.in_(latest)))
    return {
        message.group_id: {
            "id": message.id, "senderId": message.sender_id, "senderName": sender,
            "text": " ".join((message.body or attachment or shared_title(message)).split())[:140],
            "createdAt": message.created_at.isoformat() + "Z",
        }
        for message, sender, attachment in rows
    }


def payload():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise MessagingError("Send a JSON object.")
    return data


def mode(value, *, inherit=False):
    if not isinstance(value, str) or value not in MODES | ({"inherit"} if inherit else set()):
        raise MessagingError("Choose a valid messaging permission.")
    return value


def name(value):
    if not isinstance(value, str) or not 1 <= len(value.strip()) <= 60:
        raise MessagingError("Group names must be between 1 and 60 characters.")
    return value.strip()


@rooms_bp.get("/<token>/workspace")
def workspace(token):
    room, member, role = require_room(token=token)
    groups = db.session.scalars(select(RoomGroup).where(
        RoomGroup.room_id == room.id).order_by(RoomGroup.id)).all()
    previews = conversation_previews(room.id)
    members = db.session.execute(select(User.id, User.name, User.avatar,
        RoomMember.role, RoomMember.can_message).join(
        RoomMember, RoomMember.user_id == User.id).where(
        RoomMember.room_id == room.id).order_by(User.name, User.id)).all()
    return {"room": room_data(room, member.user_id, workspace=True),
            "groups": [{**group_data(group), "lastMessage": previews.get(group.id)} for group in groups],
            "members": [{"id": row.id, "name": row.name, "avatar": row.avatar,
                         "role": "owner" if room.owner_id == row.id else row.role,
                         "canMessage": row.can_message,
                         "online": bool(next(socketio.server.manager.get_participants('/', f'user:{row.id}'), None))}
                        for row in members]}


@rooms_bp.patch("/<token>/settings")
def settings(token):
    room, member, role = require_room(token=token)
    require_admin(role)
    data = payload()
    updates = {}
    if 'avatar' in data:
        updates['avatar'] = validate_avatar(data['avatar'])
    if 'preset' in data:
        if not isinstance(data['preset'], str) or data['preset'] not in dict(ROOM_PRESETS):
            raise MessagingError('Choose a valid room type.')
        updates['preset'] = data['preset']
    if "messagingMode" in data:
        updates["messaging_mode"] = mode(data["messagingMode"])
    for key, column in (("whiteboardMode", "whiteboard_mode"), ("videoSharingMode", "video_sharing_mode")):
        if key in data:
            updates[column] = mode(data[key])
    for key, column in (("whiteboardEnabled", "whiteboard_enabled"),
                        ("allowUploads", "allow_uploads"),
                        ("membersCanCreateGroups", "members_can_create_groups"),
                        ("allowJoining", "allow_joining"), ("requireJoinApproval", "require_join_approval"),
                        ("requireUploadApproval", "require_upload_approval")):
        if key in data:
            if type(data[key]) is not bool:
                raise MessagingError(f"{key} must be true or false.")
            updates[column] = data[key]
    if "eventCreationMode" in data:
        if data["eventCreationMode"] not in ("all", "admins"):
            raise MessagingError("Choose who can create events.")
        updates["event_creation_mode"] = data["eventCreationMode"]
    if "uploadLimitMb" in data:
        limit = data["uploadLimitMb"]
        if limit is not None and (type(limit) is not int or not 1 <= limit <= 10240):
            raise MessagingError("Enter a room storage limit between 1 and 10240 MB.")
        updates["upload_limit_bytes"] = limit * MEBIBYTE if limit is not None else None
    changed_fields = [column for column, value in updates.items() if getattr(room, column) != value]
    if changed_fields:
        reason = reason_text(data, "Updated: " + ", ".join(column.replace("_", " ") for column in changed_fields) + ".")
        record_action(room.id, member.user_id, "room.settings", "room", room.id, reason)
    for column in changed_fields:
        value = updates[column]
        setattr(room, column, value)
    db.session.commit()
    room_changed(room.id)
    return room_data(room, member.user_id, workspace=True)


@rooms_bp.patch("/<token>/members/<int:user_id>")
def member_settings(token, user_id):
    room, member, role = require_room(token=token)
    if role != "owner":
        raise MessagingError("Only the room owner can manage members.", 403)
    target = db.session.get(RoomMember, (room.id, user_id)) if 0 < user_id <= 2147483647 else None
    if target is None:
        raise MessagingError("Member not found.", 404)
    if user_id == room.owner_id:
        raise MessagingError("The owner's permissions cannot be changed.", 403)
    data = payload()
    if "role" in data and data["role"] not in ("admin", "member"):
        raise MessagingError("Choose admin or member.")
    if "canMessage" in data and type(data["canMessage"]) is not bool:
        raise MessagingError("canMessage must be true or false.")
    actions = []
    if "role" in data and data["role"] != target.role:
        actions.append("Role changed to " + data["role"] + ".")
    if "canMessage" in data and data["canMessage"] != target.can_message:
        actions.append("Messaging enabled." if data["canMessage"] else "Messaging restricted.")
    if actions:
        record_action(room.id, member.user_id, "member.permissions", "member", user_id,
                      reason_text(data, " ".join(actions)))
    if "role" in data:
        target.role = data["role"]
    if "canMessage" in data:
        target.can_message = data["canMessage"]
    db.session.commit()
    room_changed(room.id)
    return {"ok": True}


@rooms_bp.post("/<token>/groups")
def create_group(token):
    room, member, role = require_room(token=token)
    if role not in MODERATORS and not room.members_can_create_groups:
        raise MessagingError("Only room admins can create groups.", 403)
    data = payload()
    group = RoomGroup(room_id=room.id, name=name(data.get("name")))
    db.session.add(group)
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        raise MessagingError("A group with that name already exists.", 409) from None
    room_changed(room.id)
    return group_data(group), 201


@rooms_bp.patch("/<token>/groups/<int:group_id>")
def update_group(token, group_id):
    room, member, role = require_room(token=token)
    require_admin(role)
    group = db.session.get(RoomGroup, group_id)
    if group is None or group.room_id != room.id:
        raise MessagingError("Group not found.", 404)
    data = payload()
    new_name = name(data["name"]) if "name" in data else group.name
    new_mode = mode(data["messagingMode"], inherit=True) if "messagingMode" in data else group.messaging_mode
    group.name, group.messaging_mode = new_name, new_mode
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        raise MessagingError("A group with that name already exists.", 409) from None
    changed(room.id, group.id)
    return group_data(group)

