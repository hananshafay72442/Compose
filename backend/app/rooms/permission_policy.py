"""Room capability decisions shared by HTTP, Socket.IO and scheduled work."""
from datetime import datetime, timezone

MODERATORS = {"owner", "admin"}
_UNLOADED = object()
CAPABILITIES = frozenset({
    "upload_files", "share_videos", "whiteboard", "create_groups",
    "create_events", "restricted_messages",
})
DELEGATED = frozenset({"review_permissions", "warn_members", "suspend_members"})
DEFAULT_PROFILES = {
    "member": {"name": "Member", "description": "Inherit room settings.", "capabilities": {}},
    "contributor": {"name": "Contributor", "description": "May upload files, subject to approval and quotas.", "capabilities": {"upload_files": True}},
    "moderator": {"name": "Moderator", "description": "May warn regular members and review eligible permission requests.", "capabilities": {"warn_members": True, "review_permissions": True}},
}


def mode_allows(mode, role):
    return mode != "disabled" and (mode != "admins" or role in MODERATORS)


def resolve_permission(inherited, *, profile=None, override=None,
                       suspended=False, hard_block=False):
    for value in (profile, override):
        if value is not None and type(value) is not bool:
            raise ValueError("Permission values must be true, false, or None.")
    if hard_block or suspended:
        return False
    if override is not None:
        return override
    if profile is not None:
        return profile
    return bool(inherited)


def access_state(room, member):
    # Unsaved/simple objects are used by the pure legacy policy tests.
    if member is None or not hasattr(member, "room_id") or not hasattr(member, "user_id"):
        return None
    from ..extensions import db
    from ..models.room_permissions import MemberAccess
    return db.session.get(MemberAccess, (room.id, member.user_id))


def profiles_for(room):
    from ..extensions import db
    from ..models.room_permissions import RoomPermissionProfiles
    row = db.session.get(RoomPermissionProfiles, room.id)
    return row.profiles if row else DEFAULT_PROFILES


def profile_capabilities(room, state, profiles=None):
    if state is None or state.profile is None:
        return {}
    return (profiles if profiles is not None else profiles_for(room)).get(state.profile, {}).get("capabilities", {})


def utc_now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def is_suspended(room, member, role=None, *, state=_UNLOADED, now=None):
    if role == "owner" or getattr(member, "user_id", None) == getattr(room, "owner_id", -1):
        return False
    state = access_state(room, member) if state is _UNLOADED else state
    return bool(state and state.suspended_until and state.suspended_until > (now or utc_now()))


def room_permission(room, role, capability, *, member=None, group_mode="inherit",
                    state=_UNLOADED, profile=None):
    """A room default may be overridden; disabled modes and unavailable boards may not.

    Uploads are intentionally an exception: allow_uploads is a default, so a
    selected contributor can upload even when others cannot. Quotas, file review
    and membership are still enforced by the calling endpoints.
    """
    if capability not in CAPABILITIES:
        return False
    hard = bool(getattr(room, "archived_at", None))
    if capability == "upload_files":
        inherited = bool(room.allow_uploads)
    elif capability == "share_videos":
        inherited = mode_allows(room.video_sharing_mode, role)
        hard |= room.video_sharing_mode == "disabled"
    elif capability == "whiteboard":
        inherited = mode_allows(room.whiteboard_mode, role)
        hard |= room.whiteboard_mode == "disabled" or not getattr(room, "whiteboard_enabled", True)
    elif capability == "create_groups":
        inherited = role in MODERATORS or bool(room.members_can_create_groups)
    elif capability == "create_events":
        inherited = room.event_creation_mode != "admins" or role in MODERATORS
    else:
        inherited = (member is not None and bool(member.can_message)
                     and mode_allows(room.messaging_mode, role)
                     and mode_allows(group_mode, role))
        hard |= room.messaging_mode == "disabled" or group_mode == "disabled"
    if role == "owner":
        return resolve_permission(inherited, hard_block=hard)
    state = access_state(room, member) if state is _UNLOADED else state
    profile = profile if profile is not None else profile_capabilities(room, state)
    return resolve_permission(inherited, profile=profile.get(capability),
                              override=(state.overrides or {}).get(capability) if state else None,
                              suspended=is_suspended(room, member, role, state=state), hard_block=hard)


def moderation_allowed(room, member, role, capability):
    if capability not in DELEGATED or is_suspended(room, member, role):
        return False
    if role in MODERATORS:
        return True
    return profile_capabilities(room, access_state(room, member)).get(capability) is True
