from sqlalchemy import select
from sqlalchemy.orm import joinedload, load_only

from ..extensions import db
from ..models import Announcements, MessageAttachment, Note, Recording, RoomDeadline, RoomMessage, RoomTask, VisualPin, Resource, ResourceFolder, RoomDocument
from .permissions import RoomAccessError


# Keep source references small even when the underlying note or announcement is large.
def source_columns(query, kind):
    if kind == 'file':
        return query.options(
            load_only(MessageAttachment.message_id, MessageAttachment.original_name),
            joinedload(MessageAttachment.message).load_only(RoomMessage.group_id))
    columns = {
        'message': (RoomMessage.group_id, RoomMessage.body),
        'document': (RoomDocument.title,),
        'resource': (Resource.title, Resource.kind, Resource.file_name, Resource.size_bytes),
        'folder': (ResourceFolder.name,),
        'video': (Recording.title, Recording.version),
        'video-note': (Note.recording_id, Note.title),
        'announcement': (Announcements.title,),
        'task': (RoomTask.title,),
        'deadline': (RoomDeadline.title, RoomDeadline.due_at, RoomDeadline.completed_at, RoomDeadline.is_event),
        'pin': (VisualPin.content,),
    }
    return query.options(load_only(*columns[kind]))


def work_query(room, kind):
    if kind == "message":
        model = RoomMessage
        query = select(model).where(model.room_id == room.id, model.deleted_at.is_(None),
                                    model.review_status == "published")
    elif kind == "file":
        model = MessageAttachment
        query = select(model).join(RoomMessage).where(RoomMessage.room_id == room.id,
            RoomMessage.deleted_at.is_(None), RoomMessage.review_status == "published")
    elif kind == "folder":
        model = ResourceFolder
        query = select(model).where(model.room_id == room.id)
    elif kind == "resource":
        model = Resource
        query = select(model).where(model.room_id == room.id, model.status == "published")
    elif kind == "video-note":
        model = Note
        query = select(model).join(Recording).where(Recording.room_id == room.id, model.parent_id.is_(None))
    else:
        model = {"video": Recording, "task": RoomTask, "pin": VisualPin, "deadline": RoomDeadline, "announcement": Announcements, "document": RoomDocument}.get(kind)
        if model is None:
            return None
        query = select(model).where(model.room_id == room.id)
    return model, source_columns(query, kind)


def available_work(room, kind, item_id=None):
    spec = work_query(room, kind)
    if spec is None:
        return []
    model, query = spec
    if item_id is not None:
        query = query.where(model.id == item_id)
    rows = db.session.scalars(query.order_by(model.id.desc()).limit(40))
    return [source_data(room.token, kind, row) for row in rows]


def resolve_sources(room, values):
    """Resolve a page's shared items in batches, retaining room visibility checks."""
    grouped = {}
    for value in values:
        if value:
            grouped.setdefault(value['kind'], set()).add(value['id'])
    resolved = {}
    for kind, ids in grouped.items():
        spec = work_query(room, kind)
        if spec is None:
            continue
        model, query = spec
        for row in db.session.scalars(query.where(model.id.in_(ids))):
            resolved[(kind, row.id)] = source_data(room.token, kind, row)
    return resolved


def source_data(token, kind, row):
    root = f"/dashboard/rooms/{token}?"
    if kind == "message":
        path, title = f"view=chat&group={row.group_id}&message={row.id}", row.body or f"Message #{row.id}"
    elif kind == "document":
        path, title = f"view=documents&document={row.id}", row.title
    elif kind == "folder":
        path, title = f"view=library&folder={row.id}", row.name
    elif kind == "resource":
        path, title = f"view=library&resource={row.id}", row.title
    elif kind == "file":
        path = f"view=chat&group={row.message.group_id}&message={row.message_id}"
        title = row.original_name
    elif kind == "video":
        path, title = f"view=videos&recording={row.id}", row.title or "Workbench video"
    elif kind == "video-note":
        path, title = f"view=videos&recording={row.recording_id}&note={row.id}", row.title or "Video note"
    elif kind == "pin":
        path, title = f"view=visual-board&pin={row.id}", row.content.get("title") or "Visual Board pin"
    elif kind == "announcement":
        path, title = f"view=announcements&announcement={row.id}", row.title
    elif kind == "deadline":
        path, title = f"view=deadlines&deadline={row.id}", row.title
    else:
        path, title = f"view=tasks&task={row.id}", row.title
    extra = {}
    if kind == 'video': extra = {'version': row.version}
    if kind == 'resource': extra = {'resourceKind': row.kind, 'fileName': row.file_name, 'size': row.size_bytes}
    if kind == 'deadline': extra = {'dueAt': row.due_at.isoformat() + 'Z', 'completed': row.completed_at is not None, 'isEvent': row.is_event}
    return {"kind": kind, "id": row.id, "title": title[:150], "url": root + path, **extra}


def validate_source(room, value):
    if value is None:
        return None
    if not isinstance(value, dict):
        raise RoomAccessError("Choose a room item to link.")
    kind, item_id = value.get("kind"), value.get("id")
    if not isinstance(kind, str) or type(item_id) is not int or not 0 < item_id <= 2147483647:
        raise RoomAccessError("Choose a valid room item.")
    results = available_work(room, kind, item_id)
    if not results:
        raise RoomAccessError("The linked item is unavailable in this room.", 404)
    return {"kind": kind, "id": item_id}


def resolve_source(room, value):
    if not value:
        return None
    rows = available_work(room, value["kind"], value["id"])
    return rows[0] if rows else None
