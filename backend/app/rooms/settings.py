from .moderation_services import MEBIBYTE
from .permissions import MODES, RoomAccessError


def mode(value, *, inherit=False):
    if not isinstance(value, str) or value not in MODES | ({"inherit"} if inherit else set()):
        raise RoomAccessError("Choose a valid messaging permission.")
    return value


def permission_updates(data):
    if not isinstance(data, dict):
        raise RoomAccessError("Room settings must be a JSON object.")

    updates = {}
    for key, column in (("messagingMode", "messaging_mode"), ("whiteboardMode", "whiteboard_mode"),
                        ("videoSharingMode", "video_sharing_mode")):
        if key in data:
            updates[column] = mode(data[key])
    for key, column in (("whiteboardEnabled", "whiteboard_enabled"),
                        ("allowUploads", "allow_uploads"),
                        ("membersCanCreateGroups", "members_can_create_groups"),
                        ("allowJoining", "allow_joining"), ("requireJoinApproval", "require_join_approval"),
                        ("requireUploadApproval", "require_upload_approval")):
        if key in data:
            if type(data[key]) is not bool:
                raise RoomAccessError(f"{key} must be true or false.")
            updates[column] = data[key]
    if "eventCreationMode" in data:
        if data["eventCreationMode"] not in ("all", "admins"):
            raise RoomAccessError("Choose who can create events.")
        updates["event_creation_mode"] = data["eventCreationMode"]
    if "uploadLimitMb" in data:
        limit = data["uploadLimitMb"]
        if limit is not None and (type(limit) is not int or not 1 <= limit <= 10240):
            raise RoomAccessError("Enter a room storage limit between 1 and 10240 MB.")
        updates["upload_limit_bytes"] = limit * MEBIBYTE if limit is not None else None
    return updates
