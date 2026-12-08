"""Room capability policy, independent of HTTP, sockets, and persistence.

Callers must first verify active membership and any resource-specific rules.
This initial phase intentionally preserves legacy room-level behavior.
"""
MODERATORS = {"owner", "admin"}
CAPABILITIES = frozenset({
    "upload_files", "share_videos", "whiteboard", "create_groups",
    "create_events", "restricted_messages",
})


def mode_allows(mode, role):
    # "inherit" is used on groups; the room mode is checked independently.
    return mode != "disabled" and (mode != "admins" or role in MODERATORS)


def room_permission(room, role, capability, *, member=None, group_mode="inherit"):
    """Evaluate a legacy room capability; no role-management authority is granted.

    Archive checks, General's chat exception, feature availability, storage
    quotas and object-level authorization remain with their existing callers.
    """
    if capability == "upload_files":
        return bool(room.allow_uploads)
    if capability == "share_videos":
        return mode_allows(room.video_sharing_mode, role)
    if capability == "whiteboard":
        return mode_allows(room.whiteboard_mode, role)
    if capability == "create_groups":
        return role in MODERATORS or bool(room.members_can_create_groups)
    if capability == "create_events":
        return room.event_creation_mode != "admins" or role in MODERATORS
    if capability == "restricted_messages":
        return (member is not None and bool(member.can_message)
                and mode_allows(room.messaging_mode, role)
                and mode_allows(group_mode, role))
    # Never grant an unknown capability or a role-sensitive operation.
    return False


def resolve_permission(inherited, *, profile=None, override=None,
                       suspended=False, hard_block=False):
    """Pure precedence rule for the next phase; not yet persisted or exposed.

    None means inherit. A hard block (membership, owner-only boundary,
    archived room or disabled feature) and active suspension always win.
    """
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
