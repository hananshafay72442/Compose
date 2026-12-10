from urllib.parse import urlsplit
from uuid import uuid4

from flask import Blueprint, request
from sqlalchemy import delete, func, or_, select
from sqlalchemy.orm import joinedload

from .sources import SOURCES, fetch_sources
from ..extensions import db, socketio
from ..messaging.services import message_context
from ..models import Room, RoomMember, VisualComment, VisualPin, VisualThread
from ..rooms.permissions import MODERATORS, RoomAccessError, require_room
from ..rooms.moderation_services import record_action
from ..contributions import credit
from ..notifications.room_alerts import enqueue, invalidate

visual_board_bp = Blueprint('visual_board', __name__, url_prefix='/api/rooms/<int:room_id>/visual-board')
LANES = ('ideas', 'progress', 'updates')
COLORS = ('lavender', 'paper', 'yellow', 'mint')
KINDS = ('note', 'heading', 'checklist', 'link', *SOURCES)
MAX_PINS = 120
MAX_COORDINATE = 100_000


@visual_board_bp.errorhandler(RoomAccessError)
def access_error(error):
    return {'error': str(error)}, error.status


@visual_board_bp.after_request
def no_cache(response):
    response.headers['Cache-Control'] = 'private, no-store'
    return response


def payload():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise RoomAccessError('Send a JSON object.')
    return data


def member_access(room_id, *, write=False):
    if not 0 < room_id <= 2147483647:
        raise RoomAccessError('Room not found.', 404)
    room, member, role = require_room(room_id=room_id)
    if write:
        # Serialize room board changes, including cross-column ordering and checkbox updates.
        db.session.execute(select(Room.id).where(Room.id == room_id).with_for_update()).scalar_one()
    return room, member, role


def integer_id(value):
    return type(value) is int and 0 < value <= 2147483647


def pin_for(room_id, pin_id, *, write=False):
    pin = db.session.get(VisualPin, pin_id, with_for_update=write) if integer_id(pin_id) else None
    if pin is None or pin.room_id != room_id:
        raise RoomAccessError('Pin not found.', 404)
    return pin


def can_edit(item, member, role):
    return item.creator_id == member.user_id or role in MODERATORS


def require_edit(pin, member, role):
    if not can_edit(pin, member, role):
        raise RoomAccessError('Only the creator or a room admin can change this pin.', 403)


def text_field(value, label, limit, *, required=False):
    if not isinstance(value, str) or len(value.strip()) > limit or (required and not value.strip()):
        raise RoomAccessError(f'Enter {label} of up to {limit} characters.')
    return value.strip()


def choices(value, options, message):
    if value not in options:
        raise RoomAccessError(message)
    return value


def coordinates(data):
    x, y = data.get('x'), data.get('y')
    if any(type(value) is not int or abs(value) > MAX_COORDINATE for value in (x, y)):
        raise RoomAccessError('Choose a valid position on the board.')
    return x, y


def content_for(room, kind, data, previous=None):
    if kind in SOURCES:
        return {}
    content = {'title': text_field(data.get('title'), 'a title', 150, required=True)}
    if kind == 'heading':
        return content
    content['body'] = text_field(data.get('body', ''), 'details', 2000)
    if kind == 'link':
        url = text_field(data.get('url'), 'a link', 1000, required=True)
        try:
            parts = urlsplit(url)
            valid = (parts.scheme in ('https', 'http') and parts.hostname and not parts.username
                     and not parts.password and not any(c.isspace() or c == chr(92) or ord(c) < 32 for c in url))
        except ValueError:
            valid = False
        if not valid:
            raise RoomAccessError('Use a valid http or https link.')
        content['url'] = url
    if kind == 'checklist':
        tasks = data.get('tasks')
        if not isinstance(tasks, list) or not 1 <= len(tasks) <= 12:
            raise RoomAccessError('Add between 1 and 12 checklist items.')
        old = {task['id']: task for task in (previous or {}).get('tasks', [])}
        seen = set()
        content['tasks'] = []
        for task in tasks:
            if not isinstance(task, dict):
                raise RoomAccessError('Enter a valid checklist item.')
            task_id = task.get('id')
            if task_id is None:
                task_id = uuid4().hex
                checked = False
            elif isinstance(task_id, str) and task_id in old and task_id not in seen:
                checked = old[task_id]['checked']
            else:
                raise RoomAccessError('A checklist item has changed. Reopen the editor.')
            seen.add(task_id)
            content['tasks'].append({'id': task_id, 'checked': checked,
                                     'text': text_field(task.get('text'), 'an item', 180, required=True)})
        assigned = data.get('assigneeIds', [])
        if not isinstance(assigned, list) or len(assigned) > 12 or not all(map(integer_id, assigned)):
            raise RoomAccessError('Choose up to 12 room members.')
        if any(db.session.get(RoomMember, (room.id, user_id)) is None for user_id in assigned):
            raise RoomAccessError('Choose current room members.')
        content['assigneeIds'] = list(dict.fromkeys(assigned))
    return content


def ordered_pins(room_id):
    return select(VisualPin).where(VisualPin.room_id == room_id).order_by(VisualPin.position, VisualPin.id)


def changed(room_id):
    db.session.commit()
    socketio.emit('room:changed', {'area': 'visual-board'}, to=f'workspace:{room_id}')


def pin_data(pin, member, role, sources, comment_counts):
    source = sources.get(pin.kind, {}).get(pin.source_id)
    return {
        **(source or pin.content),
        'id': pin.id, 'kind': pin.kind, 'lane': pin.lane, 'color': pin.color,
        'position': pin.position, 'x': pin.canvas_x, 'y': pin.canvas_y,
        'group': pin.group_name,
        'subheading': pin.subheading,
        'sourceId': pin.source_id, 'creatorName': pin.creator.name if pin.creator else None,
        'unavailable': pin.kind in SOURCES and source is None,
        'canEditText': pin.creator_id == member.user_id,
        'canEdit': can_edit(pin, member, role), 'commentCount': comment_counts.get(pin.id, 0),
    }


def thread_data(thread, member, role):
    return {
        'id': thread.id, 'pinIds': [thread.pin_a_id, thread.pin_b_id],
        'canRemove': can_edit(thread, member, role),
        'label': thread.label,
    }


@visual_board_bp.get('')
def list_pins(room_id):
    _, member, role = member_access(room_id)
    pins = db.session.scalars(ordered_pins(room_id).options(joinedload(VisualPin.creator))).all()
    sources = {kind: fetch_sources(room_id, kind, {pin.source_id for pin in pins if pin.kind == kind})
               for kind in SOURCES}
    counts = dict(db.session.execute(
        select(VisualComment.pin_id, func.count(VisualComment.id))
        .join(VisualPin).where(VisualPin.room_id == room_id).group_by(VisualComment.pin_id)
    ).all())
    threads = db.session.scalars(
        select(VisualThread).where(VisualThread.room_id == room_id).order_by(VisualThread.id)
    )
    return {
        'pins': [pin_data(pin, member, role, sources, counts) for pin in pins],
        'threads': [thread_data(thread, member, role) for thread in threads],
    }


@visual_board_bp.post('/threads')
def add_thread(room_id):
    _, member, role = member_access(room_id, write=True)
    data = payload()
    start, end = data.get('fromPinId'), data.get('toPinId')
    if not integer_id(start) or not integer_id(end) or start == end:
        raise RoomAccessError('Choose two different pins.')
    a, b = sorted((start, end))
    pin_for(room_id, a, write=True)
    pin_for(room_id, b, write=True)
    pair = dict(room_id=room_id, pin_a_id=a, pin_b_id=b)
    existing = db.session.scalar(select(VisualThread.id).filter_by(**pair).with_for_update())
    if existing is not None:
        raise RoomAccessError('These pins are already connected.', 409)

    thread = VisualThread(**pair, creator_id=member.user_id,
                          label=text_field(data.get('label', ''), 'a relationship label', 60) or None)
    db.session.add(thread)
    db.session.flush()
    response = thread_data(thread, member, role)
    changed(room_id)
    return response, 201


def editable_thread(room_id, thread_id, member, role):
    thread = db.session.get(VisualThread, thread_id, with_for_update=True) if integer_id(thread_id) else None
    if thread is None or thread.room_id != room_id:
        raise RoomAccessError('Thread not found.', 404)
    if not can_edit(thread, member, role):
        raise RoomAccessError('Only the creator or a room admin can change this thread.', 403)
    return thread


@visual_board_bp.patch('/threads/<int:thread_id>')
def label_thread(room_id, thread_id):
    _, member, role = member_access(room_id, write=True)
    thread = editable_thread(room_id, thread_id, member, role)
    thread.label = text_field(payload().get('label'), 'a relationship label', 60) or None
    result = thread_data(thread, member, role)
    changed(room_id)
    return result


@visual_board_bp.delete('/threads/<int:thread_id>')
def remove_thread(room_id, thread_id):
    _, member, role = member_access(room_id, write=True)
    thread = editable_thread(room_id, thread_id, member, role)
    if thread.creator_id != member.user_id:
        record_action(room_id, member.user_id, "thread.remove", "thread", thread.id, "Removed by a room moderator.")
    db.session.delete(thread)
    changed(room_id)
    return {'ok': True}


@visual_board_bp.get('/sources/<kind>')
def list_sources(room_id, kind):
    member_access(room_id)
    choices(kind, SOURCES, 'Choose a valid pin type.')
    return {'sources': [{'id': item_id, 'title': item['title']}
                        for item_id, item in fetch_sources(room_id, kind).items()]}


@visual_board_bp.post('')
def add_pin(room_id):
    room, member, _ = member_access(room_id, write=True)
    data = payload()
    kind = choices(data.get('kind'), KINDS, 'Choose a valid pin type.')
    lane = choices(data.get('lane', 'ideas'), LANES, 'Choose a section.')
    color = choices(data.get('color'), COLORS, 'Choose a paper color.')
    x, y = coordinates(data) if 'x' in data or 'y' in data else (None, None)
    pins = db.session.scalars(ordered_pins(room_id).with_for_update()).all()
    if len(pins) >= MAX_PINS:
        raise RoomAccessError('This board is full. Unpin an item before adding another.', 409)
    source_id = None
    if kind in SOURCES:
        source_id = data.get('sourceId')
        if not integer_id(source_id) or not fetch_sources(room_id, kind, {source_id}):
            raise RoomAccessError('Choose an available item from this room.', 404)
        if any(pin.kind == kind and pin.source_id == source_id for pin in pins):
            raise RoomAccessError('That item is already pinned.', 409)
    position = max((pin.position for pin in pins if pin.lane == lane), default=-1) + 1
    group = text_field(data.get('group', ''), 'a heading', 60) or None
    subheading = text_field(data.get('subheading', ''), 'a subheading', 60) or None
    if subheading and not group:
        raise RoomAccessError('Choose a heading before adding a subheading.')
    pin = VisualPin(room_id=room_id, creator_id=member.user_id, kind=kind, lane=lane, color=color,
                    group_name=group, subheading=subheading,
                    canvas_x=x, canvas_y=y,
                    source_id=source_id, position=position, content=content_for(room, kind, data))
    db.session.add(pin)
    db.session.flush()
    credit(room_id,member.user_id,'visual-board',room_id,'Visual Board editing session',daily=True)
    changed(room_id)
    return {'id': pin.id}, 201


def move_pin(pin, lane, before_id):
    query = ordered_pins(pin.room_id).where(VisualPin.lane == lane).with_for_update()
    others = [other for other in db.session.scalars(query) if other.id != pin.id]
    index = len(others)
    if before_id is not None:
        index = next((i for i, other in enumerate(others) if other.id == before_id), None)
        if index is None:
            raise RoomAccessError('That card has moved. Try again.', 409)
    pin.lane = lane
    others.insert(index, pin)
    for position, other in enumerate(others):
        other.position = position


@visual_board_bp.patch('/<int:pin_id>')
def edit_pin(room_id, pin_id):
    room, member, role = member_access(room_id, write=True)
    pin = pin_for(room_id, pin_id, write=True)
    require_edit(pin, member, role)
    data = payload()
    if {'text', 'content', 'group', 'subheading'} & data.keys() and pin.creator_id != member.user_id:
        raise RoomAccessError('Only the person who pinned this card can edit its text.', 403)
    before = (pin.lane, pin.content, pin.color, pin.group_name, pin.subheading, pin.canvas_x, pin.canvas_y, pin.position)
    lane = choices(data.get('lane', pin.lane), LANES, 'Choose a section.')
    if 'content' in data:
        if not isinstance(data['content'], dict):
            raise RoomAccessError('Enter valid pin details.')
        pin.content = content_for(room, pin.kind, data['content'], pin.content)
    if 'text' in data:
        edit = data['text']
        if not isinstance(edit, dict) or pin.kind in SOURCES:
            raise RoomAccessError('Choose an editable text field.')
        field = edit.get('field')
        if field == 'title':
            value = text_field(edit.get('value'), 'a title', 150, required=True)
        elif field == 'body' and pin.kind != 'heading':
            value = text_field(edit.get('value'), 'details', 2000)
        else:
            raise RoomAccessError('Choose an editable text field.')
        pin.content = {**pin.content, field: value}
    if 'color' in data:
        pin.color = choices(data['color'], COLORS, 'Choose a paper color.')
    if 'group' in data:
        pin.group_name = text_field(data['group'], 'a heading', 60) or None
        if not pin.group_name:
            pin.subheading = None
    if 'subheading' in data:
        pin.subheading = text_field(data['subheading'], 'a subheading', 60) or None
        if pin.subheading and not pin.group_name:
            raise RoomAccessError('Choose a heading before adding a subheading.')
    if 'x' in data or 'y' in data:
        pin.canvas_x, pin.canvas_y = coordinates(data)
    if lane != pin.lane or 'beforeId' in data:
        before_id = data.get('beforeId')
        if before_id is not None and not integer_id(before_id):
            raise RoomAccessError('Choose a valid destination.')
        move_pin(pin, lane, before_id)
    if before != (pin.lane, pin.content, pin.color, pin.group_name, pin.subheading, pin.canvas_x, pin.canvas_y, pin.position):
        credit(room_id,member.user_id,'visual-board',room_id,'Visual Board editing session',daily=True)
    changed(room_id)
    return {'ok': True}


@visual_board_bp.put('/<int:pin_id>/tasks/<task_id>')
def check_task(room_id, pin_id, task_id):
    _, member, role = member_access(room_id, write=True)
    pin = pin_for(room_id, pin_id, write=True)
    if not can_edit(pin, member, role) and member.user_id not in pin.content.get('assigneeIds', []):
        raise RoomAccessError('Only the creator, assigned members or room admins can check items.', 403)
    checked = payload().get('checked')
    if type(checked) is not bool:
        raise RoomAccessError('Choose a valid checklist status.')
    tasks = pin.content.get('tasks', [])
    if not any(task['id'] == task_id for task in tasks):
        raise RoomAccessError('Checklist item not found.', 404)
    pin.content = {**pin.content, 'tasks': [
        {**task, 'checked': checked} if task['id'] == task_id else task for task in tasks
    ]}
    changed(room_id)
    return {'ok': True}


@visual_board_bp.delete('/<int:pin_id>')
def remove_pin(room_id, pin_id):
    _, member, role = member_access(room_id, write=True)
    pin = pin_for(room_id, pin_id, write=True)
    require_edit(pin, member, role)
    if pin.creator_id != member.user_id:
        record_action(room_id, member.user_id, "pin.remove", "pin", pin.id, "Removed by a room moderator.")
    db.session.execute(delete(VisualThread).where(
        VisualThread.room_id == room_id, or_(VisualThread.pin_a_id == pin.id, VisualThread.pin_b_id == pin.id),
    ))
    db.session.execute(delete(VisualComment).where(VisualComment.pin_id == pin.id))
    db.session.delete(pin)
    changed(room_id)
    return {'ok': True}


@visual_board_bp.get('/<int:pin_id>/comments')
def list_comments(room_id, pin_id):
    member_access(room_id)
    pin_for(room_id, pin_id)
    latest = db.session.scalars(select(VisualComment).where(VisualComment.pin_id == pin_id)
                               .options(joinedload(VisualComment.author))
                               .order_by(VisualComment.id.desc()).limit(100)).all()
    return {'comments': [{'id': row.id, 'author': row.author.name if row.author else 'Former member',
                          'body': row.body, 'mentions': row.mentions} for row in reversed(latest)]}


@visual_board_bp.post('/<int:pin_id>/comments')
def add_comment(room_id, pin_id):
    room, member, role = member_access(room_id, write=True)
    pin_for(room_id, pin_id, write=True)
    if not member.can_message or room.messaging_mode == 'disabled' or (
            room.messaging_mode == 'admins' and role not in MODERATORS):
        raise RoomAccessError('Commenting is restricted in this room.', 403)
    data = payload()
    body = text_field(data.get('body'), 'a comment', 2000, required=True)
    context = message_context(room_id, None, body, mention_ids=data.get('mentionIds'))
    comment = VisualComment(pin_id=pin_id, author_id=member.user_id, body=body, mentions=context['mentions'])
    db.session.add(comment)
    db.session.flush()
    users = {entry["userId"] for entry in comment.mentions if entry["userId"] != member.user_id}
    alerts = {user for user in users if enqueue(room.id, user, f"pin-comment:{comment.id}", "mention",
                                               f"pin:{pin_id}", "You were mentioned on a Visual Board pin",
                                               {"kind": "pin", "id": pin_id})}
    changed(room_id)
    invalidate(alerts)
    return {'ok': True}, 201
