"""Room-scoped profiles, explicit grants, requests and moderation."""
from datetime import timedelta
from uuid import uuid4

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from . import rooms_bp
from .moderation_services import reason_text, record_action
from .permission_policy import (CAPABILITIES, DELEGATED, MODERATORS, access_state,
    is_suspended, moderation_allowed, profile_capabilities, profiles_for, room_permission, utc_now)
from .permissions import RoomAccessError, require_room
from .workspace_routes import payload
from ..extensions import db
from ..messaging.events import room_changed
from ..models import Room, RoomAudit, RoomMember, User
from ..models.room_permissions import MemberAccess, PermissionRequest, RoomPermissionProfiles
from ..notifications.room_alerts import enqueue, invalidate

ROOT = "/<token>/permissions"


def target_member(room, actor, role, user_id):
    target = db.session.get(RoomMember, (room.id, user_id))
    if target is None:
        raise RoomAccessError("Member not found.", 404)
    if user_id in {room.owner_id, actor.user_id} or (target.role == "admin" and role != "owner"):
        raise RoomAccessError("You cannot change this member's access.", 403)
    return target


def state_for(room, member):
    row = access_state(room, member)
    if row is None:
        row = MemberAccess(room_id=room.id, user_id=member.user_id, overrides={})
        db.session.add(row)
    return row


def optional_reason(data):
    value = data.get("reason", "")
    if not isinstance(value, str) or len(value.strip()) > 500:
        raise RoomAccessError("Enter a reason of up to 500 characters.")
    return value.strip()


def capability_value(data):
    cap = data.get("capability")
    if not isinstance(cap, str) or cap not in CAPABILITIES:
        raise RoomAccessError("Choose a valid capability.")
    return cap


def member_data(room, member, name=None, *, states=None, profiles=None):
    role = "owner" if room.owner_id == member.user_id else member.role
    state = states.get(member.user_id) if states is not None else access_state(room, member)
    capabilities = profile_capabilities(room, state, profiles)
    active = is_suspended(room, member, role, state=state)
    return {"userId": member.user_id, "name": name, "role": role,
            "profile": state.profile if state else None,
            "profileName": (profiles if profiles is not None else profiles_for(room)).get(state.profile, {}).get('name') if state and state.profile else None,
            "overrides": (state.overrides or {}) if state else {},
            "effective": {cap: room_permission(room, role, cap, member=member, state=state, profile=capabilities)
                          for cap in sorted(CAPABILITIES)},
            "suspended": active,
            "suspendedUntil": state.suspended_until.isoformat() + "Z" if active else None,
            "suspensionReason": state.suspension_reason if active else None}


def request_data(row, name=None):
    return {"id": row.id, "userId": row.user_id, "name": name, "capability": row.capability,
            "reason": row.reason, "status": row.status, "decisionReason": row.decision_reason,
            "reviewerId": row.reviewer_id, "createdAt": row.created_at.isoformat() + "Z",
            "decidedAt": row.decided_at.isoformat() + "Z" if row.decided_at else None}


def finish(room, users=()):
    db.session.commit()
    invalidate(users)
    room_changed(room.id)


@rooms_bp.get(ROOT)
def permission_overview(token):
    room, member, role = require_room(token=token)
    delegated = {cap: moderation_allowed(room, member, role, cap) for cap in DELEGATED}
    can_manage = role in MODERATORS and not is_suspended(room, member, role)
    can_review = delegated["review_permissions"]
    profiles = profiles_for(room)
    own = member_data(room, member, profiles=profiles)
    query = (select(PermissionRequest, User.name, RoomMember.role).join(User, User.id == PermissionRequest.user_id)
        .join(RoomMember, (RoomMember.room_id == PermissionRequest.room_id) & (RoomMember.user_id == PermissionRequest.user_id)).where(
        PermissionRequest.room_id == room.id))
    if not can_review:
        query = query.where(PermissionRequest.user_id == member.user_id)
    requests = db.session.execute(query.order_by((PermissionRequest.status == "pending").desc(),
                                                  PermissionRequest.id.desc()).limit(200)).all()
    members = []
    if can_manage or any(delegated.values()):
        states = {row.user_id: row for row in db.session.scalars(select(MemberAccess).where(MemberAccess.room_id == room.id))}
        for target, name in db.session.execute(select(RoomMember, User.name).join(User, User.id == RoomMember.user_id)
                .where(RoomMember.room_id == room.id).order_by(User.name, User.id)):
            info = member_data(room, target, name, states=states, profiles=profiles)
            info["canManage"] = can_manage and target.user_id not in {member.user_id, room.owner_id} and (role == "owner" or target.role != "admin")
            info["canWarn"] = delegated["warn_members"] and target.user_id not in {member.user_id, room.owner_id} and (role == "owner" or target.role != "admin")
            info["canSuspend"] = delegated["suspend_members"] and target.user_id not in {member.user_id, room.owner_id} and (role == "owner" or target.role != "admin")
            members.append(info)
    return {"self": own, "members": members, "profiles": profiles if can_manage else {},
            "requests": [dict(request_data(row, name), canReview=can_review and row.user_id != member.user_id
                              and row.user_id != room.owner_id
                              and (role == "owner" or (target_role != "admin" and row.capability != "restricted_messages"))) for row, name, target_role in requests],
            "canEditProfiles": role == "owner", "canManage": can_manage, "canReview": can_review}


@rooms_bp.post(ROOT + "/profiles")
@rooms_bp.patch(ROOT + "/profiles/<profile_id>")
def save_profile(token, profile_id=None):
    room, member, role = require_room(token=token)
    if role != "owner":
        raise RoomAccessError("Only the owner can configure profiles.", 403)
    data = payload()
    profiles = dict(profiles_for(room))
    if profile_id is not None and profile_id not in profiles:
        raise RoomAccessError("Profile not found.", 404)
    name, description, grants = data.get("name"), data.get("description", ""), data.get("capabilities")
    if not isinstance(name, str) or not 1 <= len(name.strip()) <= 60 or not isinstance(description, str) or len(description) > 200:
        raise RoomAccessError("Enter a profile name and description.")
    if not isinstance(grants, dict) or any(key not in CAPABILITIES | DELEGATED or type(value) is not bool for key, value in grants.items()):
        raise RoomAccessError("Choose valid profile capabilities.")
    if profile_id is None and len(profiles) >= 30:
        raise RoomAccessError("A room can have up to 30 profiles.", 409)
    if any(key != profile_id and value["name"].casefold() == name.strip().casefold() for key, value in profiles.items()):
        raise RoomAccessError("A profile with that name already exists.", 409)
    key = profile_id or uuid4().hex
    profiles[key] = {"name": name.strip(), "description": description.strip(), "capabilities": grants}
    row = db.session.get(RoomPermissionProfiles, room.id)
    if row is None:
        db.session.add(RoomPermissionProfiles(room_id=room.id, profiles=profiles))
    else:
        row.profiles = profiles
    record_action(room.id, member.user_id, "profile.edit" if profile_id else "profile.create", "room", room.id, f"Profile: {name.strip()} ({key}).")
    finish(room)
    return {"id": key}, 200 if profile_id else 201


@rooms_bp.patch(ROOT + "/members/<int:user_id>")
def set_member_access(token, user_id):
    room, actor, role = require_room(token=token)
    if role not in MODERATORS:
        raise RoomAccessError("Only room owners and admins can configure members.", 403)
    target = target_member(room, actor, role, user_id)
    data = payload()
    row = state_for(room, target)
    if "profile" in data:
        key = data["profile"]
        profiles = profiles_for(room)
        if key is not None and (not isinstance(key, str) or key not in profiles):
            raise RoomAccessError("Choose a valid profile.")
        sensitive = DELEGATED | {"restricted_messages"}
        if role != "owner" and (sensitive & set(profile_capabilities(room, row)) or
                                (key is not None and sensitive & set(profiles[key]["capabilities"]))):
            raise RoomAccessError("Only the owner can assign profiles with moderation or messaging privileges.", 403)
        row.profile = key
        record_action(room.id, actor.user_id, "profile.assign" if key else "profile.remove", "member", user_id, f"Profile: {profiles[key]['name'] if key else 'Inherited'}.")
    if "overrides" in data:
        values = data["overrides"]
        if not isinstance(values, dict) or not values or any(key not in CAPABILITIES or (value is not None and type(value) is not bool) for key, value in values.items()):
            raise RoomAccessError("Choose valid individual permissions.")
        if role != "owner" and "restricted_messages" in values:
            raise RoomAccessError("Only the owner can change individual messaging permissions.", 403)
        overrides = dict(row.overrides or {})
        for key, value in values.items():
            if value is None:
                overrides.pop(key, None)
            else:
                overrides[key] = value
            record_action(room.id, actor.user_id, "permission.override", "member", user_id,
                          f"{key}: {'Inherited' if value is None else 'Allowed' if value else 'Denied'}.")
        row.overrides = overrides
    if not ({"profile", "overrides"} & data.keys()):
        raise RoomAccessError("Choose a profile or permission override.")
    finish(room)
    return {"ok": True}


@rooms_bp.post(ROOT + "/requests")
def submit_permission(token):
    room, member, role = require_room(token=token)
    data = payload()
    cap = capability_value(data)
    if room_permission(room, role, cap, member=member):
        raise RoomAccessError("You already have this permission.", 409)
    row = PermissionRequest(room_id=room.id, user_id=member.user_id, capability=cap,
                            reason=optional_reason(data), pending_marker=1)
    db.session.add(row)
    try:
        db.session.flush()
    except IntegrityError:
        db.session.rollback()
        raise RoomAccessError("A request for this permission is already pending.", 409) from None
    record_action(room.id, member.user_id, "permission.request", "member", member.user_id, f"{cap}: {row.reason}"[:500])
    finish(room)
    return request_data(row), 201


@rooms_bp.patch(ROOT + "/requests/<int:request_id>")
def decide_permission(token, request_id):
    room, actor, role = require_room(token=token, allow_suspended=True)
    row = db.session.get(PermissionRequest, request_id) if 0 < request_id <= 2147483647 else None
    if not row or row.room_id != room.id:
        raise RoomAccessError("Permission request not found.", 404)
    if row.status != "pending":
        raise RoomAccessError("This request has already been decided.", 409)
    data = payload()
    decision = data.get("decision")
    if decision == "cancel":
        if row.user_id != actor.user_id:
            raise RoomAccessError("Only the requester can cancel.", 403)
        row.status = "cancelled"
    elif decision in ("approve", "reject"):
        if not moderation_allowed(room, actor, role, "review_permissions"):
            raise RoomAccessError("You cannot review permission requests.", 403)
        target = target_member(room, actor, role, row.user_id)
        if role != "owner" and row.capability == "restricted_messages":
            raise RoomAccessError("Only the owner can review individual messaging permissions.", 403)
        if decision == "approve":
            # Disabled features require an owner/admin to change the room setting first.
            if (row.capability == 'whiteboard' and (not room.whiteboard_enabled or room.whiteboard_mode == 'disabled')
                    or row.capability == 'share_videos' and room.video_sharing_mode == 'disabled'
                    or row.capability == 'restricted_messages' and room.messaging_mode == 'disabled'):
                raise RoomAccessError('Enable this feature in room settings before granting access.', 409)
            if is_suspended(room, target):
                raise RoomAccessError('Restore this member before approving access.', 409)
            state = state_for(room, target)
            state.overrides = {**(state.overrides or {}), row.capability: True}
        row.status = "approved" if decision == "approve" else "rejected"
        row.reviewer_id = actor.user_id
    else:
        raise RoomAccessError("Choose a valid decision.")
    row.pending_marker = None
    row.decided_at = utc_now()
    row.decision_reason = optional_reason(data)
    record_action(room.id, actor.user_id, "permission." + row.status, "member", row.user_id,
                  f"{row.capability}: {row.decision_reason}"[:500])
    users = set()
    if decision != "cancel" and enqueue(room.id, row.user_id, f"permission:{row.id}", "approval", "permissions",
            f"Permission request {row.status}: {row.capability.replace('_', ' ')}", {"kind": "permission", "id": row.id}):
        users.add(row.user_id)
    finish(room, users)
    return {"ok": True}


@rooms_bp.post(ROOT + "/members/<int:user_id>/moderate")
def moderate(token, user_id):
    room, actor, role = require_room(token=token)
    data = payload()
    action = data.get("action")
    if action not in ("warn", "suspend", "restore"):
        raise RoomAccessError("Choose a moderation action.")
    if not moderation_allowed(room, actor, role, "warn_members" if action == "warn" else "suspend_members"):
        raise RoomAccessError("You cannot perform this moderation action.", 403)
    target = target_member(room, actor, role, user_id)
    reason = reason_text(data)
    now = utc_now()
    if action == "warn":
        event = "moderation.warning"
    else:
        state = state_for(room, target)
        if action == "suspend":
            minutes = data.get("minutes")
            if type(minutes) is not int or not 1 <= minutes <= 43200:
                raise RoomAccessError("Suspension must be between 1 minute and 30 days.")
            if state.suspended_until and state.suspended_until <= now:
                record_action(room.id, None, "moderation.expire", "member", user_id,
                              f"Suspension expired at {state.suspended_until.isoformat()}Z.")
            state.suspended_until = now + timedelta(minutes=minutes)
            state.suspension_reason = reason
            event = "moderation.suspend"
            reason = f"Until {state.suspended_until.isoformat()}Z: {reason}"[:500]
        else:
            if not is_suspended(room, target, state=state):
                raise RoomAccessError("Member is not suspended.", 409)
            state.suspended_until = None
            state.suspension_reason = None
            event = "moderation.restore"
    record_action(room.id, actor.user_id, event, "member", user_id, reason)
    finish(room)
    if action == "suspend":
        from .meetings import revoke_access
        revoke_access(room.id, user_id)
    return {"ok": True}


@rooms_bp.get(ROOT + "/members/<int:user_id>/history")
def member_history(token, user_id):
    room, actor, role = require_room(token=token)
    if user_id != actor.user_id and not (role in MODERATORS or any(moderation_allowed(room, actor, role, cap) for cap in DELEGATED)):
        raise RoomAccessError("You cannot view this moderation history.", 403)
    if not db.session.get(RoomMember, (room.id, user_id)):
        raise RoomAccessError("Member not found.", 404)
    rows = db.session.scalars(select(RoomAudit).where(RoomAudit.room_id == room.id,
        RoomAudit.target_type == "member", RoomAudit.target_id == user_id)
        .order_by(RoomAudit.id.desc()).limit(100)).all()
    return {"entries": [{"id": row.id, "action": row.action, "reason": row.reason,
                         "actorId": row.actor_id, "createdAt": row.created_at.isoformat() + "Z"} for row in rows]}


def expire_suspensions():
    now = utc_now()
    keys = db.session.execute(select(MemberAccess.room_id, MemberAccess.user_id)
        .where(MemberAccess.suspended_until <= now).order_by(MemberAccess.room_id).limit(100)).all()
    for room_id, user_id in keys:
        room = db.session.get(Room, room_id, with_for_update=True)
        state = db.session.get(MemberAccess, (room_id, user_id), with_for_update=True, populate_existing=True)
        if room and state and state.suspended_until and state.suspended_until <= now:
            reason = f"Suspension expired at {state.suspended_until.isoformat()}Z."
            state.suspended_until = None
            state.suspension_reason = None
            record_action(room_id, None, "moderation.expire", "member", user_id, reason)
            db.session.commit()
            room_changed(room_id)
        else:
            db.session.rollback()
