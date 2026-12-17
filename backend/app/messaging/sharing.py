from flask import request
from sqlalchemy import select, or_
from . import messaging_bp
from .routes import ROOT, payload, discussion_data
from .services import message_client_id, message_context, validate_body
from .events import changed
from ..extensions import db
from ..models import Resource, ResourceFolder, RoomMessage, Announcements, RoomDeadline
from ..rooms.permission_policy import room_permission
from ..rooms.permissions import require_group, require_room, RoomAccessError
from ..rooms.work_sources import validate_source, source_data
from ..rooms.moderation_services import record_action
from ..notifications.room_alerts import invalidate, message_alerts

KINDS = ('folder', 'resource', 'announcement', 'deadline', 'video')


def create_item(room, member, role, values):
    if not isinstance(values, dict): raise RoomAccessError('Choose an announcement or deadline to create.')
    kind = values.get('kind')
    if kind == 'deadline':
        from ..deadlines.routes import can_create, validate
        if not can_create(room, role, member=member): raise RoomAccessError('Only room admins can create deadlines here.', 403)
        row = RoomDeadline(room_id=room.id, creator_id=member.user_id, **validate(values))
    elif kind == 'announcement':
        title, text = values.get('title'), values.get('announcement')
        if not isinstance(title, str) or not 1 <= len(title.strip()) <= 150 or not isinstance(text, str) or not 1 <= len(text.strip()) <= 10000:
            raise RoomAccessError('Enter a title (up to 150 characters) and announcement (up to 10,000 characters).')
        row = Announcements(room_id=room.id, creator_id=member.user_id, title=title.strip(), announcement=text.strip())
    else: raise RoomAccessError('Create an announcement or deadline.')
    db.session.add(row); db.session.flush()
    record_action(room.id, member.user_id, f'{kind}.create', kind, row.id, f'{kind.capitalize()} created from chat.')
    return {'kind': kind, 'id': row.id}


def save_share(room, group_id, member, role, data, forwarded=False):
    client_id = message_client_id(data.get('clientId'))
    previous = db.session.scalar(select(RoomMessage).where(RoomMessage.group_id == group_id,
        RoomMessage.sender_id == member.user_id, RoomMessage.client_id == client_id).with_for_update())
    if previous:
        if previous.kind != 'share' or previous.deleted_at or previous.review_status != 'published':
            raise RoomAccessError('This share was already removed or its identifier is in use.', 409)
        return discussion_data(room, previous, member.user_id)
    caption = validate_body(data.get('body'), optional=True)
    context = message_context(room.id, group_id, caption, data.get('replyToId'), data.get('mentionIds'))
    if data.get('create') is not None:
        if data.get('source') is not None: raise RoomAccessError('Create a new item or select an existing one.')
        source = create_item(room, member, role, data['create'])
    else:
        source = data.get('source')
    if not isinstance(source, dict) or source.get('kind') not in KINDS:
        raise RoomAccessError('Choose a library item, announcement, deadline or Workbench video.')
    if source['kind'] == 'video' and not room_permission(room, role, 'share_videos', member=member):
        raise RoomAccessError('Your room permissions do not allow sharing videos.', 403)
    source = validate_source(room, source)
    row = RoomMessage(room_id=room.id, group_id=group_id, sender_id=member.user_id, kind='share', body=caption,
        work_source=source, client_id=client_id, forwarded=forwarded, **context)
    db.session.add(row); db.session.flush()
    recipients = message_alerts(row)
    db.session.commit(); invalidate(recipients)
    return discussion_data(room, row, member.user_id)


@messaging_bp.post(ROOT + '/share')
def share_message(room_id, group_id):
    room, member, role, _ = require_group(room_id, group_id, writing=True)
    result = save_share(room, group_id, member, role, payload())
    changed(room_id, group_id)
    return result, 201


@messaging_bp.get('/room/<token>/share-items')
def share_items(token):
    room, _, _ = require_room(token=token)
    kind = request.args.get('kind')
    if kind not in ('announcement', 'deadline'): raise RoomAccessError('Choose announcements or deadlines.')
    term = request.args.get('q', '').strip()
    try:
        offset = int(request.args.get('offset', 0))
        if not 0 <= offset <= 100000 or len(term) > 200: raise ValueError()
    except ValueError: raise RoomAccessError('Invalid page or search.') from None
    model = Announcements if kind == 'announcement' else RoomDeadline
    content = model.announcement if kind == 'announcement' else model.description
    query = select(model).where(model.room_id == room.id)
    if term: query = query.where(or_(model.title.icontains(term, autoescape=True), content.icontains(term, autoescape=True)))
    rows = list(db.session.scalars(query.order_by(model.id.desc()).offset(offset).limit(51)))
    return {'items': [{**source_data(room.token, kind, row), 'excerpt': getattr(row, 'announcement', getattr(row, 'description', ''))[:160]} for row in rows[:50]],
        'nextOffset': offset + 50 if len(rows) > 50 else None}
