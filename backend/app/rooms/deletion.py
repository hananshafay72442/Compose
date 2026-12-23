from flask import request
from sqlalchemy import delete, select

from . import rooms_bp
from .permissions import RoomAccessError, require_room
from ..extensions import db, socketio
from ..messaging.events import channel
from ..messaging.file_rules import discard_stored_file
from ..models import (
    Announcements, BoardElement, EventNotification, EventReminderPreference,
    MessageAttachment, PushDelivery, Recording, RoomEvent, RoomGroup, RoomMember,
    MemberGpa, RoomGpa, RoomMessage,
)
from ..notifications.room_alerts import invalidate


@rooms_bp.delete('/<token>')
def delete_room(token):
    room, _, role = require_room(token=token, allow_archived=True)
    if role != 'owner':
        raise RoomAccessError('Only the room owner can delete this room.', 403)
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or data.get('confirmation') != 'DELETE':
        raise RoomAccessError('Type DELETE to confirm room deletion.')

    room_id = room.id
    members = db.session.scalars(select(RoomMember.user_id).where(RoomMember.room_id == room_id)).all()
    groups = db.session.scalars(select(RoomGroup.id).where(RoomGroup.room_id == room_id)).all()
    messages = select(RoomMessage.id).where(RoomMessage.room_id == room_id)
    attachments = MessageAttachment.message_id.in_(messages)
    filenames = db.session.scalars(select(MessageAttachment.stored_name).where(attachments)).all()
    events = select(RoomEvent.id).where(RoomEvent.room_id == room_id)
    notifications = select(EventNotification.id).where(EventNotification.event_id.in_(events))

    db.session.execute(delete(MessageAttachment).where(attachments))
    db.session.execute(delete(PushDelivery).where(PushDelivery.notification_id.in_(notifications)))
    db.session.execute(delete(EventNotification).where(EventNotification.event_id.in_(events)))
    db.session.execute(delete(EventReminderPreference).where(EventReminderPreference.event_id.in_(events)))
    # Also clear private marks on databases without cascading foreign keys.
    from ..models.room_permissions import MemberAccess, PermissionRequest, RoomPermissionProfiles
    for model in (MemberGpa, RoomGpa, PermissionRequest, MemberAccess, RoomPermissionProfiles, RoomMessage, RoomGroup, RoomEvent, Recording, BoardElement, Announcements, RoomMember):
        db.session.execute(delete(model).where(model.room_id == room_id))
    from .meetings import close_call, end_room_call
    meeting_code = end_room_call(room_id)
    db.session.flush()
    db.session.delete(room)
    db.session.commit()
    if meeting_code:
        close_call(meeting_code, "This room was deleted.")

    for filename in filenames:
        discard_stored_file(filename)
    from ..whiteboard.events import revoke_access
    for user_id in members:
        revoke_access(room_id, user_id)
    workspace = f'workspace:{room_id}'
    socketio.emit('room:changed', {'area': 'workspace'}, to=workspace)
    for name in (workspace, f'whiteboard:{room_id}', *(channel(room_id, group_id) for group_id in groups)):
        socketio.close_room(name, namespace='/')
    invalidate(members)
    return {'deleted': True}
