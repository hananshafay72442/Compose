from .types import ROOM_PRESETS, validate_avatar
from flask import request
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from . import rooms_bp
from .permissions import (MODERATORS, RoomAccessError as MessagingError, general_group_id,
                          require_admin, require_room)
from .permission_policy import access_state, room_permission, is_suspended, profile_capabilities
from .services import room_data
from .settings import mode, permission_updates
from .moderation_services import reason_text, record_action
from ..extensions import db, socketio
from ..messaging.events import changed, room_changed
from ..models import RoomGroup, RoomMember, User
from .work_sources import resolve_sources
from ..models.messaging import MessageAttachment, RoomMessage


@rooms_bp.errorhandler(MessagingError)
def workspace_error(error):
    db.session.rollback()
    return {"error": str(error)}, error.status


def group_data(group, *, is_general=False):
    return {"id": group.id, "name": group.name, "isGeneral": is_general,
            "messagingMode": "all" if is_general else group.messaging_mode}


def conversation_previews(room):
    room_id = room.id
    latest = select(func.max(RoomMessage.id)).where(
        RoomMessage.room_id == room_id, RoomMessage.deleted_at.is_(None),
        RoomMessage.review_status == "published",
    ).group_by(RoomMessage.group_id)
    rows = db.session.execute(select(
        RoomMessage.group_id, RoomMessage.id, RoomMessage.sender_id, RoomMessage.body,
        RoomMessage.kind, RoomMessage.work_source, RoomMessage.created_at,
        User.name, MessageAttachment.original_name
    ).join(User, User.id == RoomMessage.sender_id).outerjoin(
        MessageAttachment, MessageAttachment.message_id == RoomMessage.id
    ).where(RoomMessage.id.in_(latest))).all()
    sources = resolve_sources(room, (row.work_source for row in rows
                                      if row.kind == 'share' and not row.body and not row.original_name))

    def shared_title(message):
        if message.kind != 'share':
            return ''
        ref = message.work_source
        linked = sources.get((ref['kind'], ref['id'])) if ref else None
        return f"Shared {linked['kind']}: {linked['title']}" if linked else 'Shared item unavailable'

    return {
        message.group_id: {
            "id": message.id, "senderId": message.sender_id, "senderName": message.name,
            "text": " ".join((message.body or message.original_name or shared_title(message)).split())[:140],
            "createdAt": message.created_at.isoformat() + "Z",
        }
        for message in rows
    }


def payload():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise MessagingError("Send a JSON object.")
    return data


def name(value):
    if not isinstance(value, str) or not 1 <= len(value.strip()) <= 60:
        raise MessagingError("Group names must be between 1 and 60 characters.")
    return value.strip()


@rooms_bp.get("/<token>/workspace")
def workspace(token):
    room, member, role = require_room(token=token)
    groups = db.session.scalars(select(RoomGroup).where(
        RoomGroup.room_id == room.id).order_by(RoomGroup.id)).all()
    previews = conversation_previews(room)
    access = access_state(room, member)
    profile = profile_capabilities(room, access)
    suspended = is_suspended(room, member, role, state=access)
    members = db.session.execute(select(User.id, User.name, User.avatar,
        RoomMember.role, RoomMember.can_message).join(
        RoomMember, RoomMember.user_id == User.id).where(
        RoomMember.room_id == room.id).order_by(User.name, User.id)).all()
    from .meetings import meeting_status

    return {"room": room_data(room, member.user_id, workspace=True, member_count=len(members)),
            "meeting": meeting_status(room, member, role),
            "groups": [{**group_data(group, is_general=index == 0), "lastMessage": previews.get(group.id),
                        "canSend": not room.archived_at and not suspended and
                            (index == 0 or room_permission(room, role, "restricted_messages", member=member, group_mode=group.messaging_mode, state=access, profile=profile))}
                       for index, group in enumerate(groups)],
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
    updates.update(permission_updates(data))
    changed_fields = [column for column, value in updates.items() if getattr(room, column) != value]
    if changed_fields:
        reason = reason_text(data, "Updated: " + ", ".join(column.replace("_", " ") for column in changed_fields) + ".")
        record_action(room.id, member.user_id, "room.settings", "room", room.id, reason)
    for column in changed_fields:
        value = updates[column]
        setattr(room, column, value)
    db.session.commit()
    if "whiteboard_enabled" in changed_fields and not room.whiteboard_enabled:
        from .meetings import stop_board_presentation
        stop_board_presentation(room.id)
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
    if not room_permission(room, role, "create_groups", member=member):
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
    is_general = group.id == general_group_id(room.id)
    group.name, group.messaging_mode = new_name, "all" if is_general else new_mode
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        raise MessagingError("A group with that name already exists.", 409) from None
    changed(room.id, group.id)
    return group_data(group, is_general=is_general)

