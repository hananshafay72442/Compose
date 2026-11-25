from .permissions import RoomAccessError

ROOM_PRESETS = [('general', 'General'), ('university', 'University'), ('project', 'Project'),
                ('study', 'Study Group'), ('community', 'Community')]
ROOM_AVATARS = {f'room-{index}' for index in range(1, 10)}


def validate_avatar(value):
    if value is not None and (not isinstance(value, str) or value not in ROOM_AVATARS):
        raise RoomAccessError('Choose one of the available room pictures.')
    return value
