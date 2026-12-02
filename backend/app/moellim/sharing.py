"""Explicit course-to-room sharing; tokens and submissions remain private."""
from sqlalchemy import select, exists
from . import moellim_bp
from .models import MoodleConnection, MoodleActivity, UniversityRoomLink, UniversityRoomDeadline
from ..account import current_user, payload
from ..extensions import db
from ..models import Room, RoomMember, RoomDeadline
from ..rooms.permissions import require_room, require_admin, RoomAccessError, MODERATORS
from ..notifications.room_alerts import enqueue
from .client import base_url


def origin_key(connection, source_key):
    import hashlib
    return hashlib.sha256(f"{connection.provider}:{connection.site_url or base_url()}:{source_key}".encode()).hexdigest()


def without_personal_copies(query, user_id):
    # Prefer the student’s own university copy, including personalized due dates.
    duplicate = select(UniversityRoomDeadline.id).join(MoodleActivity,
        MoodleActivity.origin_key == UniversityRoomDeadline.source_key).where(
        UniversityRoomDeadline.deadline_id == RoomDeadline.id,
        MoodleActivity.user_id == user_id).correlate(RoomDeadline)
    return query.where(~exists(duplicate))


def share_deadlines(user_id, activities, connection):
    recipients = set()
    for link in db.session.scalars(select(UniversityRoomLink).where(UniversityRoomLink.user_id == user_id)):
        room = db.session.get(Room, link.room_id, with_for_update=True, populate_existing=True)
        member = db.session.get(RoomMember, (link.room_id, user_id), with_for_update=True, populate_existing=True)
        if not room or room.archived_at or not member or (room.owner_id != user_id and member.role not in MODERATORS):
            continue
        for item in activities:
            if item['source_key'].startswith('shared:'):
                continue  # Never re-publish a copy imported from another room.
            if (link.course != '*' and item['course'] != link.course) or not item.get('due_at') or item['kind'] == 'course':
                continue
            key = origin_key(connection, item['source_key'])
            mapping = db.session.scalar(select(UniversityRoomDeadline).where(UniversityRoomDeadline.room_id == room.id, UniversityRoomDeadline.source_key == key))
            deadline = db.session.get(RoomDeadline, mapping.deadline_id) if mapping else None
            fresh = deadline is None
            if fresh:
                deadline = RoomDeadline(room_id=room.id, creator_id=user_id, title='', description='', due_at=item['due_at'])
                db.session.add(deadline)
                db.session.flush()
                if mapping:
                    mapping.deadline_id = deadline.id
                else:
                    db.session.add(UniversityRoomDeadline(room_id=room.id, source_key=key, deadline_id=deadline.id))
            changed = not fresh and deadline.due_at != item['due_at']
            deadline.title = (connection.provider.capitalize() + ' · ' + item['title'])[:150]
            # Share only the task and its public course context, never personal submission data.
            deadline.description = f"University · {connection.provider.capitalize()} · {item['course']}\n{item['url']}"[:3000]
            deadline.due_at = item['due_at']
            if fresh or changed:
                for uid in db.session.scalars(select(RoomMember.user_id).where(RoomMember.room_id == room.id)):
                    recipients.add(uid)
                    enqueue(room.id, uid, f"university:{deadline.id}:{deadline.due_at.isoformat()}", 'assignment',
                            'university', 'University deadline: ' + deadline.title, {'kind': 'deadline', 'id': deadline.id})

    return recipients


@moellim_bp.get('/sharing')
def sharing_status():
    user = current_user()
    rooms = db.session.execute(select(Room, RoomMember).join(RoomMember, RoomMember.room_id == Room.id).where(RoomMember.user_id == user.id, Room.archived_at.is_(None))).all()
    return {'rooms': [{'id': room.id, 'name': room.room_name} for room, member in rooms if room.owner_id == user.id or member.role in MODERATORS],
            'links': [{'id': row.id, 'roomId': row.room_id, 'course': row.course} for row in db.session.scalars(select(UniversityRoomLink).where(UniversityRoomLink.user_id == user.id))],
            'courses': sorted(set(db.session.scalars(select(MoodleActivity.course).where(MoodleActivity.user_id == user.id, MoodleActivity.due_at.is_not(None)))))}


@moellim_bp.post('/sharing')
def connect_room():
    user, data = current_user(), payload()
    room_id = data.get('roomId')
    if type(room_id) is not int:
        raise RoomAccessError('Choose a room.')
    room, member, role = require_room(room_id=room_id)
    require_admin(role)
    links = db.session.scalars(select(UniversityRoomLink).where(UniversityRoomLink.room_id == room.id)).all()
    if any(link.user_id != user.id for link in links):
        raise RoomAccessError('Another admin already connected this room. Ask them to disconnect it first.', 409)
    connection = db.session.get(MoodleConnection, user.id)
    course = data.get('course')
    if not connection or not isinstance(course, str) or (course != '*' and not db.session.scalar(select(MoodleActivity.id).where(MoodleActivity.user_id == user.id, MoodleActivity.course == course, MoodleActivity.due_at.is_not(None)))):
        raise RoomAccessError('Choose a synchronized course or all courses.')
    existing = next((link for link in links if link.course in (course, '*')), None)
    if course == '*':
        for link in links:
            if link.course != '*':
                db.session.delete(link)
    if not existing:
        db.session.add(UniversityRoomLink(room_id=room.id, user_id=user.id, course=course))
    db.session.flush()
    recipients = share_deadlines(user.id, [dict(source_key=row.source_key, kind=row.kind, title=row.title, course=row.course, url=row.url, due_at=row.due_at) for row in db.session.scalars(select(MoodleActivity).where(MoodleActivity.user_id == user.id))], connection)
    db.session.commit()
    from ..notifications.room_alerts import invalidate
    invalidate(recipients)
    return {'ok': True}, 201


@moellim_bp.delete('/sharing/<int:link_id>')
def disconnect_room(link_id):
    user = current_user()
    link = db.session.get(UniversityRoomLink, link_id)
    if not link:
        raise RoomAccessError('Room connection not found.', 404)
    room, member, role = require_room(room_id=link.room_id)
    require_admin(role)
    if link.user_id != user.id:
        raise RoomAccessError('Only the connecting admin can disconnect this account.', 403)
    db.session.delete(link)
    db.session.commit()
    return {'ok': True}



def matching_activity(deadline_id, user_id):
    return db.session.scalar(select(MoodleActivity).join(UniversityRoomDeadline,
        UniversityRoomDeadline.source_key == MoodleActivity.origin_key).where(
        UniversityRoomDeadline.deadline_id == deadline_id, MoodleActivity.user_id == user_id))


def university_completions(deadline_ids, user_id):
    rows = db.session.execute(select(UniversityRoomDeadline.deadline_id, MoodleActivity.completed_at)
        .join(MoodleActivity, MoodleActivity.origin_key == UniversityRoomDeadline.source_key)
        .where(UniversityRoomDeadline.deadline_id.in_(deadline_ids), MoodleActivity.user_id == user_id,
               MoodleActivity.completed_at.is_not(None))).all() if deadline_ids else []
    return dict(rows)


def clear_linked_completions(activity, user_id):
    from ..models import DeadlineCompletion
    db.session.execute(db.delete(DeadlineCompletion).where(
        DeadlineCompletion.user_id == user_id,
        DeadlineCompletion.deadline_id.in_(select(UniversityRoomDeadline.deadline_id).where(
            UniversityRoomDeadline.source_key == activity.origin_key))))
