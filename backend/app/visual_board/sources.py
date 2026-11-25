from sqlalchemy import select

from ..extensions import db
from ..models import Announcements, MessageAttachment, RoomDeadline, RoomEvent, RoomMessage


SOURCES = {
    'announcement': Announcements,
    'event': RoomEvent,
    'deadline': RoomDeadline,
    'file': MessageAttachment,
}


def fetch_sources(room_id, kind, ids=None):
    model = SOURCES[kind]
    query = select(model)
    if kind == 'file':
        query = query.add_columns(RoomMessage.group_id).join(RoomMessage).where(
            RoomMessage.room_id == room_id, RoomMessage.deleted_at.is_(None),
            RoomMessage.review_status == "published")
    else:
        query = query.where(model.room_id == room_id)
        if kind == 'event':
            query = query.where(RoomEvent.cancelled_at.is_(None))
    if ids is not None:
        if not ids:
            return {}
        query = query.where(model.id.in_(ids))
    else:
        query = query.order_by(model.id.desc()).limit(100)

    result = {}
    for row in db.session.execute(query):
        item = row[0]
        if kind == 'file':
            url = f'/api/rooms/{room_id}/groups/{row.group_id}/messages/files/{item.id}'
            result[item.id] = {'title': item.original_name, 'url': url,
                               'image': item.mime_type in ('image/png', 'image/jpeg')}
        elif kind == 'announcement':
            result[item.id] = {'title': item.title, 'body': item.announcement}
        else:
            time = item.starts_at if kind == 'event' else item.due_at
            result[item.id] = {
                'title': item.title, 'body': item.description,
                'date': time.isoformat() + 'Z',
                'detail': item.location if kind == 'event' else ('Completed' if item.completed_at else ''),
            }
    return result
