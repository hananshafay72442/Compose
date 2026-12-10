"""Permission-scoped search across joined rooms, without per-room request fan-out."""
from urllib.parse import urlencode
from flask import g, request
from sqlalchemy import and_, case, cast, func, or_, select, String
from . import rooms_bp
from .permissions import RoomAccessError
from ..extensions import db
from ..models import (
    Room, RoomMember, RoomGroup, RoomDocument, Resource, ResourceFolder,
    RoomMessage, MessageAttachment, RoomTask, RoomDeadline, Announcements, Note, Recording,
)

KINDS = ('room', 'conversation', 'document', 'resource', 'folder', 'file',
         'message', 'task', 'deadline', 'announcement', 'video-note')
PREVIEW_LIMIT = 6
FILTER_LIMIT = 25


@rooms_bp.get('/search')
def global_search():
    # The rooms blueprint requires a valid session and sets Cache-Control: no-store.
    term = request.args.get('q', '').strip()
    kind = request.args.get('kind', 'all')
    if len(term) > 200 or kind not in ('all', *KINDS):
        raise RoomAccessError('Invalid search filter.')
    if len(term) < 2:
        return {'items': [], 'moreKinds': []}

    limit = PREVIEW_LIMIT if kind == 'all' else FILTER_LIMIT
    grouped = {name: [] for name in KINDS}

    def find(category, model, title, fields, route, *, room_id=None,
             joins=(), conditions=(), extra=()):
        if kind not in ('all', category):
            return
        # Rank name matches before body-only matches, escape literal LIKE metacharacters,
        # and select only a short title and routing metadata (never document blobs/files).
        name = func.coalesce(title, '')
        rank = case((func.lower(name) == term.lower(), 0),
                    (name.istartswith(term, autoescape=True), 1),
                    (name.icontains(term, autoescape=True), 2), else_=3)
        query = select(model.id, func.substr(name, 1, 150), Room.token,
                       Room.room_name, rank, *extra).select_from(model)
        for target, predicate in joins:
            query = query.join(target, predicate)
        if model is not Room:
            query = query.join(Room, Room.id == (room_id if room_id is not None else model.room_id))
        # Re-check membership in every category query. Archived rooms remain readable,
        # consistent with require_room and existing room search.
        query = query.join(RoomMember, and_(
            RoomMember.room_id == Room.id, RoomMember.user_id == g.user.id))
        query = query.where(*conditions, or_(*(field.icontains(term, autoescape=True) for field in fields)))
        rows = db.session.execute(query.order_by(rank, model.id.desc()).limit(limit + 1))
        for ident, label, token, room_name, score, *details in rows:
            params = route(ident, details)
            url = '/dashboard/rooms/' + token
            if params:
                url += '?' + urlencode(params)
            grouped[category].append((score, ident, {
                'kind': category, 'id': ident, 'title': label or 'Untitled',
                'roomName': room_name, 'url': url,
            }))

    find('room', Room, Room.room_name, (Room.room_name, Room.description), lambda i, x: {})
    find('conversation', RoomGroup, RoomGroup.name, (RoomGroup.name, Room.room_name),
         lambda i, x: {'view': 'chat', 'group': i}, room_id=RoomGroup.room_id)
    find('document', RoomDocument, RoomDocument.title,
         (RoomDocument.title, RoomDocument.search_text, RoomDocument.topic),
         lambda i, x: {'view': 'documents', 'document': i})
    resource_fields = (Resource.title, Resource.description, Resource.content,
                       Resource.file_name, cast(Resource.tags, String))
    find('resource', Resource, Resource.title, resource_fields,
         lambda i, x: {'view': 'library', 'resource': i},
         conditions=(Resource.status == 'published', Resource.kind != 'file'))
    find('folder', ResourceFolder, ResourceFolder.name, (ResourceFolder.name,),
         lambda i, x: {'view': 'library', 'folder': i})
    find('file', Resource, Resource.title, resource_fields,
         lambda i, x: {'view': 'library', 'resource': i},
         conditions=(Resource.status == 'published', Resource.kind == 'file'))

    visible_messages = (RoomMessage.deleted_at.is_(None),
                        RoomMessage.review_status == 'published')
    same_group = and_(RoomGroup.id == RoomMessage.group_id, RoomGroup.room_id == RoomMessage.room_id)
    find('file', MessageAttachment, MessageAttachment.original_name,
         (MessageAttachment.original_name, RoomMessage.body),
         lambda i, x: {'view': 'chat', 'group': x[0], 'message': x[1]},
         room_id=RoomMessage.room_id,
         joins=((RoomMessage, RoomMessage.id == MessageAttachment.message_id), (RoomGroup, same_group)),
         conditions=visible_messages, extra=(RoomMessage.group_id, RoomMessage.id))
    find('message', RoomMessage, RoomMessage.body, (RoomMessage.body,),
         lambda i, x: {'view': 'chat', 'group': x[0], 'message': i},
         joins=((RoomGroup, same_group),), conditions=visible_messages,
         extra=(RoomMessage.group_id,))
    find('task', RoomTask, RoomTask.title, (RoomTask.title, RoomTask.description),
         lambda i, x: {'view': 'tasks', 'task': i})
    from ..moellim.sharing import room_deadlines_for
    find('deadline', RoomDeadline, RoomDeadline.title, (RoomDeadline.title, RoomDeadline.description),
         lambda i, x: {'view': 'deadlines', 'deadline': i},
         conditions=(RoomDeadline.id.in_(room_deadlines_for(g.user.id).with_only_columns(RoomDeadline.id)),))
    find('announcement', Announcements, Announcements.title, (Announcements.title, Announcements.announcement),
         lambda i, x: {'view': 'announcements', 'announcement': i})
    find('video-note', Note, Note.title, (Note.title, Note.content, Recording.title),
         lambda i, x: {'view': 'videos', 'recording': x[0], 'note': i},
         room_id=Recording.room_id, joins=((Recording, Recording.id == Note.recording_id),),
         conditions=(Note.parent_id.is_(None),), extra=(Note.recording_id,))

    items, more = [], []
    for category, results in grouped.items():
        results.sort(key=lambda entry: (entry[0], -entry[1], entry[2]['url']))
        items.extend(row[2] for row in results[:limit])
        if len(results) > limit:
            more.append(category)
    return {'items': items, 'moreKinds': more}
