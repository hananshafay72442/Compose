from sqlalchemy import select

from ..extensions import db
from ..models import Announcements, MessageAttachment, Note, Recording, Room, RoomDeadline, RoomEvent, RoomMessage, RoomTask, Resource, RoomDocument
from ..rooms.work_sources import source_data


SOURCES = {
    'announcement': Announcements,
    'event': RoomEvent,
    'deadline': RoomDeadline,
    'file': MessageAttachment,
    'task': RoomTask,
    'video-note': Note,
    'resource': Resource,
    'document': RoomDocument,
}


def fetch_sources(room_id, kind, ids=None):
    model = SOURCES[kind]
    query = select(model)
    if kind == 'file':
        query = query.add_columns(RoomMessage.group_id).join(RoomMessage).where(
            RoomMessage.room_id == room_id, RoomMessage.deleted_at.is_(None),
            RoomMessage.review_status == "published")
    elif kind == 'video-note':
        query = query.join(Recording).where(Recording.room_id == room_id, Note.parent_id.is_(None))
    else:
        query = query.where(model.room_id == room_id)
        if kind == 'resource':
            query = query.where(Resource.status == 'published')
        if kind == 'event':
            query = query.where(RoomEvent.cancelled_at.is_(None))
    if ids is not None:
        if not ids:
            return {}
        query = query.where(model.id.in_(ids))
    else:
        query = query.order_by(model.id.desc()).limit(100)

    token = db.session.get(Room, room_id).token if kind in ('task', 'video-note', 'resource', 'document') else None
    result = {}
    for row in db.session.execute(query):
        item = row[0]
        if kind == 'file':
            url = f'/api/rooms/{room_id}/groups/{row.group_id}/messages/files/{item.id}'
            result[item.id] = {'title': item.original_name, 'url': url,
                               'image': item.mime_type in ('image/png', 'image/jpeg')}
        elif kind == 'announcement':
            result[item.id] = {'title': item.title, 'body': item.announcement}
        elif kind in ('task', 'video-note', 'resource', 'document'):
            source = source_data(token, kind, item)
            result[item.id] = {'title': source['title'], 'url': source['url'],
                               'body': item.content if kind == 'video-note' else item.search_text[:240] if kind == 'document' else item.description}
        else:
            time = item.starts_at if kind == 'event' else item.due_at
            result[item.id] = {
                'title': item.title, 'body': item.description,
                'date': time.isoformat() + 'Z',
                'detail': item.location if kind == 'event' else ('Completed' if item.completed_at else ''),
            }
    return result
