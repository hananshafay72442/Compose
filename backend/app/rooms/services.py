import secrets

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from ..extensions import db
from ..models import Room, RoomMember, RoomGroup
from .permission_policy import CAPABILITIES, access_state, is_suspended, profile_capabilities, room_permission


def room_data(room, user_id, *, workspace=False):
    member_count = db.session.scalar(
        select(func.count()).select_from(RoomMember).where(RoomMember.room_id == room.id)
    )
    data = {
        "token": room.token,
        "roomName": room.room_name,
        "description": room.description,
        "preset": room.preset,
        "avatar": room.avatar,
        "memberCount": member_count,
        "isOwner": room.owner_id == user_id,
        "archived": room.archived_at is not None,
    }
    if workspace:
        member = db.session.get(RoomMember, (room.id, user_id))
        state = access_state(room, member)
        profile = profile_capabilities(room, state)
        data.update({
            "id": room.id, "userId": user_id,
            "inviteCode": room.invite_code or room.token,
            "role": "owner" if room.owner_id == user_id else member.role,
            "canMessage": member.can_message,
            "suspended": is_suspended(room, member, state=state),
            "effectivePermissions": {cap: room_permission(room, "owner" if room.owner_id == user_id else member.role, cap, member=member, state=state, profile=profile) for cap in sorted(CAPABILITIES)},
            "settings": {
                "messagingMode": room.messaging_mode,
                "allowUploads": room.allow_uploads,
                "membersCanCreateGroups": room.members_can_create_groups,
                "allowJoining": room.allow_joining,
                "requireJoinApproval": room.require_join_approval,
                "requireUploadApproval": room.require_upload_approval,
                "uploadLimitMb": room.upload_limit_bytes // (1024 * 1024) if room.upload_limit_bytes is not None else None,
                "whiteboardEnabled": room.whiteboard_enabled,
                "whiteboardMode": room.whiteboard_mode,
                "videoSharingMode": room.video_sharing_mode,
                "eventCreationMode": room.event_creation_mode,
            },
        })
    return data


def list_rooms(user_id):
    # Scope the aggregation before counting; unrelated rooms need no work.
    visible_rooms = select(RoomMember.room_id).where(
        RoomMember.user_id == user_id
    ).correlate(None)
    counts = (
        select(RoomMember.room_id, func.count().label("member_count"))
        .where(RoomMember.room_id.in_(visible_rooms))
        .group_by(RoomMember.room_id).subquery()
    )
    rows = db.session.execute(
        select(Room, counts.c.member_count)
        .join(RoomMember, RoomMember.room_id == Room.id)
        .join(counts, counts.c.room_id == Room.id)
        .where(RoomMember.user_id == user_id)
        .order_by(Room.created_at.desc(), Room.id.desc())
    ).all()
    return [{
        "token": room.token,
        "roomName": room.room_name,
        "description": room.description,
        "preset": room.preset,
        "avatar": room.avatar,
        "memberCount": count,
        "isOwner": room.owner_id == user_id,
        "archived": room.archived_at is not None,
    } for room, count in rows]


def create_room(user_id, room_name, description, preset, avatar=None, *, settings=None):
    initial_settings = {"whiteboard_enabled": preset == "project", **(settings or {})}
    # A unique constraint handles simultaneous requests generating the same token.
    for _ in range(10):
        room = Room(
            token=str(secrets.randbelow(900000) + 100000),
            room_name=room_name, description=description, preset=preset, avatar=avatar, owner_id=user_id,
            **initial_settings,
        )
        db.session.add(room)
        try:
            db.session.flush()
            db.session.add(RoomMember(room_id=room.id, user_id=user_id))
            db.session.add(RoomGroup(room_id=room.id, name="General"))
            db.session.commit()
            return room
        except IntegrityError:
            db.session.rollback()
            if db.session.scalar(select(Room.id).where(Room.token == room.token)) is None:
                raise
    raise RuntimeError("Could not generate a room token. Please try again.")


def join_room(room, user_id):
    key = (room.id, user_id)
    if db.session.get(RoomMember, key) is None:
        db.session.add(RoomMember(room_id=room.id, user_id=user_id))
        try:
            db.session.commit()
        except IntegrityError:
            db.session.rollback()
            # Joining twice, including concurrent requests, creates one membership.
            if db.session.get(RoomMember, key) is None:
                raise
    return room
