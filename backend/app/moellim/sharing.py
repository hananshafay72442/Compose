"""Explicit course-to-room sharing. Tokens, files and submissions remain private."""
from sqlalchemy import and_, case, exists, func, or_, select
from sqlalchemy.orm import aliased
from . import moellim_bp
from .models import MoodleConnection, MoodleActivity, UniversityRoomLink, UniversityRoomDeadline
from .deadline_identity import module_link_key
from ..account import current_user, payload
from ..extensions import db
from ..models import Room, RoomMember, RoomDeadline
from ..rooms.permissions import require_room, require_admin, RoomAccessError, MODERATORS, is_suspended
from ..notifications.room_alerts import enqueue
from .client import base_url


def origin_key(connection, source_key):
    import hashlib
    return hashlib.sha256(f"{connection.provider}:{connection.site_url or base_url()}:{source_key}".encode()).hexdigest()


def matching_deadline(activity=MoodleActivity):
    return or_(and_(UniversityRoomDeadline.link_key.is_not(None),
                    UniversityRoomDeadline.link_key == activity.link_key),
               UniversityRoomDeadline.source_key == activity.origin_key)


def without_personal_copies(query, user_id):
    # Prefer the student’s own university copy, including personalized due dates.
    duplicate = select(UniversityRoomDeadline.id).join(MoodleActivity, matching_deadline()).where(
        UniversityRoomDeadline.deadline_id == RoomDeadline.id,
        MoodleActivity.user_id == user_id, MoodleActivity.due_at.is_not(None)).correlate(RoomDeadline, RoomMember)
    return query.where(~exists(duplicate))


def ranked_deadline_ids(query, identity, model, *order):
    # Ordinary deadlines have no university identity and retain their own row.
    rank = func.row_number().over(
        partition_by=(identity, case((identity.is_(None), model.id))),
        order_by=(*order, model.due_at, model.id))
    copies = query.with_only_columns(model.id.label('id'), rank.label('copy_number')).subquery()
    return select(copies.c.id).where(copies.c.copy_number == 1)


def room_deadlines_for(user_id, room_id=None, *, prefer_personal=False):
    from ..models.deadlines import completed_for

    query = select(RoomDeadline).join(RoomMember, RoomMember.room_id == RoomDeadline.room_id).where(
        RoomMember.user_id == user_id, RoomDeadline.due_at >= RoomMember.joined_at)
    if room_id is not None:
        query = query.where(RoomDeadline.room_id == room_id)
    if prefer_personal:
        query = without_personal_copies(query, user_id)
    query = query.outerjoin(UniversityRoomDeadline, UniversityRoomDeadline.deadline_id == RoomDeadline.id)
    identity = func.coalesce(UniversityRoomDeadline.link_key, UniversityRoomDeadline.source_key)
    done = or_(RoomDeadline.completed_at.is_not(None), completed_for(user_id))
    ids = ranked_deadline_ids(query, identity, RoomDeadline, case((done, 0), else_=1))
    return select(RoomDeadline).where(RoomDeadline.id.in_(ids))


def visible_activities(user_id):
    # Web sync can confirm submissions for assignments discovered through a
    # room. Such copies are visible while at least one matching room is eligible.
    eligible_room = (select(UniversityRoomDeadline.id)
        .join(RoomDeadline, RoomDeadline.id == UniversityRoomDeadline.deadline_id)
        .join(RoomMember, RoomMember.room_id == RoomDeadline.room_id)
        .where(matching_deadline(), RoomMember.user_id == user_id,
               RoomDeadline.due_at >= RoomMember.joined_at).correlate(MoodleActivity))
    return select(MoodleActivity).where(MoodleActivity.user_id == user_id,
        or_(~MoodleActivity.source_key.startswith('shared:'), exists(eligible_room)))


def personal_deadlines_for(user_id):
    query = visible_activities(user_id).where(MoodleActivity.due_at.is_not(None))
    identity = func.coalesce(MoodleActivity.link_key, MoodleActivity.origin_key)
    shared = case((MoodleActivity.source_key.startswith('shared:'), 1), else_=0)
    submitted = case((MoodleActivity.submitted_at.is_not(None), 0), else_=1)
    ids = ranked_deadline_ids(query, identity, MoodleActivity, submitted, shared)
    return select(MoodleActivity).where(MoodleActivity.id.in_(ids))


def share_course_updates(user_id, activities, connection, new_uploads=()):
    from ..announcements.services import stage_announcement
    recipients = set()
    links = db.session.execute(select(UniversityRoomLink.id, UniversityRoomLink.room_id)
        .where(UniversityRoomLink.user_id == user_id).order_by(UniversityRoomLink.room_id)).all()
    for link_id, room_id in links:
        room = db.session.get(Room, room_id, with_for_update=True, populate_existing=True)
        member = db.session.get(RoomMember, (room_id, user_id), with_for_update=True, populate_existing=True)
        if not room or room.archived_at or not member or (room.owner_id != user_id and member.role not in MODERATORS):
            continue
        # Check for a disconnect or opt-out after acquiring the same lock as the room settings.
        link = db.session.get(UniversityRoomLink, link_id, with_for_update=True, populate_existing=True)
        if not link or link.room_id != room.id or link.user_id != user_id:
            continue
        if link.announce_uploads and new_uploads and not is_suspended(room, member, member.role):
            for item in new_uploads:
                if link.course not in ('*', item.course):
                    continue
                _, alerted = stage_announcement(item.title[:150], f'New upload on Moellim — {item.course}',
                                                room.id, user_id, automatic=True)
                recipients.update(alerted)
        for item in activities:
            if item['source_key'].startswith('shared:'):
                continue  # Never re-publish a copy imported from another room.
            if (link.course != '*' and item['course'] != link.course) or not item.get('due_at') or item['kind'] == 'course':
                continue
            key = origin_key(connection, item['source_key'])
            link_key = module_link_key(item['url'], item['kind'])
            matches = UniversityRoomDeadline.source_key == key
            if link_key:
                matches = or_(matches, UniversityRoomDeadline.link_key == link_key)
            mapping = db.session.scalar(select(UniversityRoomDeadline)
                .where(UniversityRoomDeadline.room_id == room.id, matches)
                .order_by(UniversityRoomDeadline.id).limit(1))
            deadline = db.session.get(RoomDeadline, mapping.deadline_id) if mapping else None
            fresh = deadline is None
            if fresh:
                deadline = RoomDeadline(room_id=room.id, creator_id=user_id, title='', description='', due_at=item['due_at'])
                db.session.add(deadline)
                db.session.flush()
                if mapping:
                    mapping.deadline_id = deadline.id
                else:
                    mapping = UniversityRoomDeadline(room_id=room.id, source_key=key, deadline_id=deadline.id)
                    db.session.add(mapping)
            mapping.link_key = link_key
            changed = not fresh and deadline.due_at != item['due_at']
            deadline.title = (connection.provider.capitalize() + ' · ' + item['title'])[:150]
            # Share only the task and its public course context, never personal submission data.
            deadline.description = f"University · {connection.provider.capitalize()} · {item['course']}\n{item['url']}"[:3000]
            deadline.due_at = item['due_at']
            if fresh or changed:
                for uid in db.session.scalars(select(RoomMember.user_id).where(
                        RoomMember.room_id == room.id, RoomMember.joined_at <= deadline.due_at)):
                    recipients.add(uid)
                    enqueue(room.id, uid, f"university:{deadline.id}:{deadline.due_at.isoformat()}", 'assignment',
                            'university', 'University deadline: ' + deadline.title, {'kind': 'deadline', 'id': deadline.id})

    return recipients


def shareable_courses(user_id):
    names = select(MoodleActivity.course).where(MoodleActivity.user_id == user_id,
                                                MoodleActivity.due_at.is_not(None))
    connection = db.session.get(MoodleConnection, user_id)
    if connection and connection.provider == 'moellim':
        # A course with no pending assignments can still have new material.
        names = names.union(select(MoodleActivity.title).where(
            MoodleActivity.user_id == user_id, MoodleActivity.kind == 'course'))
    return sorted(set(db.session.scalars(names)))


@moellim_bp.get('/sharing')
def sharing_status():
    user = current_user()
    rooms = db.session.execute(select(Room, RoomMember).join(RoomMember, RoomMember.room_id == Room.id).where(RoomMember.user_id == user.id, Room.archived_at.is_(None))).all()
    return {'rooms': [{'id': room.id, 'name': room.room_name} for room, member in rooms if room.owner_id == user.id or member.role in MODERATORS],
            'links': [{'id': row.id, 'roomId': row.room_id, 'course': row.course,
                       'announceUploads': row.announce_uploads} for row in db.session.scalars(
                           select(UniversityRoomLink).where(UniversityRoomLink.user_id == user.id))],
            'courses': shareable_courses(user.id)}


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
    if not connection or not isinstance(course, str) or (course != '*' and course not in shareable_courses(user.id)):
        raise RoomAccessError('Choose a synchronized course or all courses.')
    existing = next((link for link in links if link.course in (course, '*')), None)
    if course == '*':
        for link in links:
            if link.course != '*':
                db.session.delete(link)
    if not existing:
        db.session.add(UniversityRoomLink(room_id=room.id, user_id=user.id, course=course))
    db.session.flush()
    deadlines = db.session.scalars(select(MoodleActivity).where(
        MoodleActivity.user_id == user.id, MoodleActivity.due_at.is_not(None)))
    recipients = share_course_updates(user.id, [dict(source_key=row.source_key, kind=row.kind,
        title=row.title, course=row.course, url=row.url, due_at=row.due_at) for row in deadlines], connection)
    db.session.commit()
    from ..notifications.room_alerts import invalidate
    invalidate(recipients)
    return {'ok': True}, 201


@moellim_bp.patch('/sharing/<int:link_id>')
def set_upload_announcements(link_id):
    user, data = current_user(), payload()
    enabled = data.get('announceUploads')
    if type(enabled) is not bool:
        raise RoomAccessError('Choose whether to announce new uploads.')
    link = db.session.get(UniversityRoomLink, link_id)
    if not link or link.user_id != user.id:
        raise RoomAccessError('Room connection not found.', 404)
    room, _, role = require_room(room_id=link.room_id)
    require_admin(role)
    connection = db.session.get(MoodleConnection, user.id)
    if not connection or connection.provider != 'moellim':
        raise RoomAccessError('Upload announcements require a Moellim connection.')
    link = db.session.get(UniversityRoomLink, link_id, with_for_update=True, populate_existing=True)
    if not link or link.user_id != user.id or link.room_id != room.id:
        raise RoomAccessError('Room connection not found.', 404)
    link.announce_uploads = enabled
    db.session.commit()
    return {'ok': True}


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
    return db.session.scalar(select(MoodleActivity).join(UniversityRoomDeadline, matching_deadline()).where(
        UniversityRoomDeadline.deadline_id == deadline_id, MoodleActivity.user_id == user_id)
        .order_by(MoodleActivity.submitted_at.is_(None), MoodleActivity.source_key.startswith('shared:'),
                  MoodleActivity.due_at.is_(None), MoodleActivity.due_at, MoodleActivity.id).limit(1))


def university_completions(deadline_ids, user_id):
    rows = db.session.execute(select(UniversityRoomDeadline.deadline_id, func.max(MoodleActivity.completed_at))
        .join(MoodleActivity, matching_deadline())
        .where(UniversityRoomDeadline.deadline_id.in_(deadline_ids), MoodleActivity.user_id == user_id,
               MoodleActivity.completed_at.is_not(None)).group_by(UniversityRoomDeadline.deadline_id)).all() if deadline_ids else []
    return dict(rows)


def clear_linked_completions(activity, user_id):
    from ..models import DeadlineCompletion
    db.session.execute(db.delete(DeadlineCompletion).where(
        DeadlineCompletion.user_id == user_id,
        DeadlineCompletion.deadline_id.in_(select(UniversityRoomDeadline.deadline_id).where(
            matching_deadline(activity)))))
