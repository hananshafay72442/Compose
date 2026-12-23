from flask import request
from datetime import date, datetime, timedelta
from secrets import token_hex
from sqlalchemy import select
from sqlalchemy.orm import joinedload

from . import rooms_bp
from .moderation_services import access_request, reason_text, record_action, storage_total
from .permissions import RoomAccessError, require_admin, require_room
from .workspace_routes import payload
from ..extensions import db
from ..messaging.events import changed, revoke_room_access, room_changed
from ..messaging.file_rules import discard_file, download_attachment
from ..models import CalendarSubscription, MemberGpa, RoomAccessRequest, RoomAudit, RoomGroup, RoomMember, RoomMessage, RoomReport, RoomTask
from ..models.messaging import ScheduledMessage, utc_now
from ..models.room_permissions import MemberAccess, PermissionRequest
from ..notifications.room_alerts import enqueue, invalidate, message_alerts


def admin_room(token):
    room, member, role = require_room(token=token)
    require_admin(role)
    return room, member, role


def room_record(model, room_id, record_id):
    record = db.session.get(model, record_id, with_for_update=True) if 0 < record_id <= 2147483647 else None
    if record is None or record.room_id != room_id:
        raise RoomAccessError("This item is not in the room.", 404)
    return record


def decide(data, options):
    value = data.get("decision")
    if not isinstance(value, str) or value not in options:
        raise RoomAccessError("Choose a valid decision.")
    return value


def timestamp(value):
    return value.isoformat() + "Z"


def submission_data(message):
    return {"id": message.id, "file": message.attachment.to_dict(), "caption": message.body,
            "author": message.sender.name, "groupId": message.group_id, "status": message.review_status,
            "reason": message.review_reason, "createdAt": timestamp(message.created_at)}


@rooms_bp.get("/<token>/administration")
def administration(token):
    room, _, _ = admin_room(token)
    requests = db.session.scalars(select(RoomAccessRequest).options(joinedload(RoomAccessRequest.user))
        .where(RoomAccessRequest.room_id == room.id).order_by(
            (RoomAccessRequest.status == "pending").desc(), RoomAccessRequest.id.desc()).limit(50)).all()
    submissions = db.session.scalars(select(RoomMessage)
        .options(joinedload(RoomMessage.attachment), joinedload(RoomMessage.sender))
        .where(RoomMessage.room_id == room.id, RoomMessage.review_status == "pending",
               RoomMessage.deleted_at.is_(None)).order_by(RoomMessage.id).limit(50)).all()
    reports = db.session.scalars(select(RoomReport).options(joinedload(RoomReport.reporter),
        joinedload(RoomReport.message).joinedload(RoomMessage.sender),
        joinedload(RoomReport.message).joinedload(RoomMessage.attachment))
        .where(RoomReport.room_id == room.id, RoomReport.status == "pending")
        .order_by(RoomReport.id).limit(50)).all()
    return {"usedBytes": int(storage_total(room.id)),
            "requests": [{"id": row.id, "name": row.user.name, "status": row.status,
                          "reason": row.reason, "createdAt": timestamp(row.created_at)} for row in requests],
            "submissions": [submission_data(row) for row in submissions],
            "reports": [{"id": row.id, "reason": row.reason,
                         "reporter": row.reporter.name if row.reporter else "Deleted account",
                         "createdAt": timestamp(row.created_at), "messageId": row.message_id,
                         "sender": row.message.sender.name, "body": row.message.body, "groupId": row.message.group_id,
                         "attachmentId": row.message.attachment.id if row.message.attachment else None,
                         "attachment": row.message.attachment.original_name if row.message.attachment else None,
                         "removed": row.message.deleted_at is not None} for row in reports]}


@rooms_bp.get("/<token>/administration/audit")
def audit_log(token):
    room, _, _ = admin_room(token)
    query = select(RoomAudit).options(joinedload(RoomAudit.actor)).where(RoomAudit.room_id == room.id)
    for key, column in (("member", RoomAudit.target_id), ("moderator", RoomAudit.actor_id)):
        value = request.args.get(key, "")
        if value:
            if not value.isascii() or not value.isdigit() or len(value) > 10 or not 0 < int(value) <= 2147483647:
                raise RoomAccessError("Invalid audit filter.")
            query = query.where(column == int(value))
            if key == "member":
                query = query.where(RoomAudit.target_type == "member")
    action = request.args.get("action", "")
    if action:
        if len(action) > 40:
            raise RoomAccessError("Invalid audit action.")
        query = query.where(RoomAudit.action == action)
    for key in ("from", "to"):
        value = request.args.get(key, "")
        if value:
            try:
                day = datetime.combine(date.fromisoformat(value), datetime.min.time())
                query = query.where(RoomAudit.created_at >= day if key == "from" else RoomAudit.created_at < day + timedelta(days=1))
            except (ValueError, OverflowError):
                raise RoomAccessError("Invalid audit date.") from None
    before = request.args.get("before", "")
    if before:
        if not before.isascii() or not before.isdigit() or len(before) > 10 or not 0 < int(before) <= 2147483647:
            raise RoomAccessError("Invalid audit page.")
        query = query.where(RoomAudit.id < int(before))
    rows = db.session.scalars(query.order_by(RoomAudit.id.desc()).limit(51)).all()
    return {"nextCursor": rows[49].id if len(rows) > 50 else None,
            "entries": [{"id": row.id, "actor": row.actor.name if row.actor else ("System" if row.action == "moderation.expire" else "Deleted account"), "actorId": row.actor_id,
                         "action": row.action, "targetType": row.target_type, "targetId": row.target_id,
                         "reason": row.reason, "createdAt": timestamp(row.created_at)} for row in rows[:50]]}


@rooms_bp.put("/<token>/administration/invite")
def rotate_invitation(token):
    room, member, _ = admin_room(token)
    reason = reason_text(payload())
    room.invite_code = token_hex(8)
    record_action(room.id, member.user_id, "room.invite", "room", room.id, reason)
    db.session.commit()
    room_changed(room.id)
    return {"inviteCode": room.invite_code}


@rooms_bp.patch("/<token>/administration/requests/<int:request_id>")
def review_join(token, request_id):
    room, member, _ = admin_room(token)
    row = room_record(RoomAccessRequest, room.id, request_id)
    data = payload()
    decision = decide(data, {"approve", "reject"} if row.status == "pending" else {"allow"})
    reason = reason_text(data, "Approved membership request." if decision == "approve" else None)
    if decision == "reject":
        row.status, row.reason = "rejected", reason
    else:
        if decision == "approve":
            if not room.allow_joining:
                raise RoomAccessError("Enable joining before approving requests.", 409)
            if db.session.get(RoomMember, (room.id, row.user_id), with_for_update=True) is None:
                db.session.add(RoomMember(room_id=room.id, user_id=row.user_id))
        db.session.delete(row)
    record_action(room.id, member.user_id, "access." + decision, "member", row.user_id, reason)
    users = set()
    if decision == "approve" and enqueue(room.id, row.user_id, f"join:{row.id}:{row.created_at.isoformat()}",
            "approval", "join", "Your join request was approved", {"kind": "room", "id": room.id}):
        users.add(row.user_id)
    db.session.commit()
    invalidate(users)
    room_changed(room.id)
    return {"ok": True}


@rooms_bp.delete("/<token>/members/<int:user_id>")
def remove_member(token, user_id):
    room, member, role = admin_room(token)
    target = db.session.get(RoomMember, (room.id, user_id), with_for_update=True) if 0 < user_id <= 2147483647 else None
    if target is None:
        raise RoomAccessError("Member not found.", 404)
    if user_id in {room.owner_id, member.user_id} or (target.role == "admin" and role != "owner"):
        raise RoomAccessError("Only the owner can remove another admin. The owner cannot be removed.", 403)
    reason = reason_text(payload())
    row = access_request(room.id, user_id)
    if row is None:
        row = RoomAccessRequest(room_id=room.id, user_id=user_id)
        db.session.add(row)
    row.status, row.reason = "removed", reason
    for model in (PermissionRequest, MemberAccess, MemberGpa):
        db.session.execute(db.delete(model).where(model.room_id == room.id, model.user_id == user_id))
    db.session.delete(target)
    db.session.execute(db.update(RoomTask).where(
        RoomTask.room_id == room.id, RoomTask.assignee_id == user_id).values(assignee_id=None))
    record_action(room.id, member.user_id, "member.remove", "member", user_id, reason)
    db.session.commit()
    revoke_room_access(room.id, user_id)
    room_changed(room.id)
    return {"ok": True}


@rooms_bp.delete("/<token>/membership")
def leave_membership(token):
    from ..moellim.models import UniversityRoomLink

    room, member, role = require_room(token=token, allow_archived=True, allow_suspended=True)
    if role == "owner":
        raise RoomAccessError("Transfer ownership to another member before leaving, or delete the room.", 409)
    user_id = member.user_id
    db.session.execute(db.delete(CalendarSubscription).where(
        CalendarSubscription.room_id == room.id, CalendarSubscription.user_id == user_id))
    db.session.execute(db.delete(ScheduledMessage).where(
        ScheduledMessage.sender_id == user_id,
        ScheduledMessage.group_id.in_(select(RoomGroup.id).where(RoomGroup.room_id == room.id))))
    db.session.execute(db.delete(UniversityRoomLink).where(
        UniversityRoomLink.room_id == room.id, UniversityRoomLink.user_id == user_id))
    db.session.execute(db.update(RoomTask).where(
        RoomTask.room_id == room.id, RoomTask.assignee_id == user_id).values(assignee_id=None))
    record_action(room.id, user_id, "member.leave", "member", user_id, "Left the room.")
    for model in (PermissionRequest, MemberGpa):
        db.session.execute(db.delete(model).where(model.room_id == room.id, model.user_id == user_id))
    # Leaving must not allow a member to evade an unexpired suspension by rejoining.
    access = db.session.get(MemberAccess, (room.id, user_id))
    if access is not None:
        access.profile = None
        access.overrides = {}
        if access.suspended_until is None:
            db.session.delete(access)
    db.session.delete(member)
    db.session.commit()
    revoke_room_access(room.id, user_id)
    room_changed(room.id)
    invalidate({user_id})
    return {"left": True}


@rooms_bp.put("/<token>/administration/owner")
def transfer_room(token):
    room, member, role = require_room(token=token)
    if role != "owner":
        raise RoomAccessError("Only the room owner can transfer ownership.", 403)
    data = payload()
    user_id = data.get("userId")
    if type(user_id) is not int or not 0 < user_id <= 2147483647 or user_id == member.user_id:
        raise RoomAccessError("Choose a different room member.")
    target = db.session.get(RoomMember, (room.id, user_id), with_for_update=True)
    if target is None:
        raise RoomAccessError("Member not found.", 404)
    reason = reason_text(data)
    from .permission_policy import is_suspended
    if is_suspended(room, target):
        raise RoomAccessError("Restore this member before transferring ownership.", 409)
    room.owner_id = target.user_id
    member.role, target.role = "admin", "member"
    record_action(room.id, member.user_id, "room.transfer", "member", target.user_id, reason)
    db.session.commit()
    room_changed(room.id)
    return {"ok": True}


@rooms_bp.put("/<token>/administration/archive")
def archive_room(token):
    room, member, role = require_room(token=token, allow_archived=True)
    if role != "owner":
        raise RoomAccessError("Only the room owner can archive or restore it.", 403)
    data = payload()
    archived = data.get("archived")
    if type(archived) is not bool:
        raise RoomAccessError("Choose whether to archive the room.")
    reason = reason_text(data)
    if archived != (room.archived_at is not None):
        room.archived_at = utc_now() if archived else None
        from .meetings import close_call, end_room_call
        meeting_code = end_room_call(room.id) if archived else None
        record_action(room.id, member.user_id, "room.archive" if archived else "room.restore", "room", room.id, reason)
        db.session.commit()
        if meeting_code:
            close_call(meeting_code, "This room was archived.")
        room_changed(room.id)
    return {"ok": True, "archived": archived}


@rooms_bp.get("/<token>/submissions")
def own_submissions(token):
    room, member, _ = require_room(token=token)
    rows = db.session.scalars(select(RoomMessage)
        .options(joinedload(RoomMessage.attachment), joinedload(RoomMessage.sender))
        .where(RoomMessage.room_id == room.id, RoomMessage.sender_id == member.user_id,
               RoomMessage.review_reason.is_not(None) | (RoomMessage.review_status == "pending"))
        .order_by(RoomMessage.id.desc()).limit(30)).all()
    return {"submissions": [submission_data(row) for row in rows]}


@rooms_bp.patch("/<token>/administration/submissions/<int:message_id>")
def review_upload(token, message_id):
    room, member, _ = admin_room(token)
    message = room_record(RoomMessage, room.id, message_id)
    if message.review_status != "pending" or message.deleted_at is not None:
        raise RoomAccessError("This submission has already been reviewed.", 409)
    data = payload()
    decision = decide(data, {"approve", "reject"})
    reason = reason_text(data, "Approved for the room." if decision == "approve" else None)
    message.review_status = "published" if decision == "approve" else "rejected"
    message.review_reason = reason
    record_action(room.id, member.user_id, "submission." + decision, "message", message.id, reason)
    users = message_alerts(message) if decision == "approve" else set()
    if message.sender_id != member.user_id and enqueue(room.id, message.sender_id, f"file-review:{message.id}",
            "approval", "submissions", f"File submission {'approved' if decision == 'approve' else 'rejected'}",
            {"kind": "submissions", "id": message.id}):
        users.add(message.sender_id)
    db.session.commit()
    invalidate(users)
    if decision == "reject":
        discard_file(message.attachment)
    changed(room.id, message.group_id)
    return {"ok": True}


@rooms_bp.get("/<token>/administration/submissions/<int:message_id>/file")
def download_submission(token, message_id):
    room, _, _ = admin_room(token)
    message = db.session.get(RoomMessage, message_id) if 0 < message_id <= 2147483647 else None
    if (message is None or message.room_id != room.id or message.review_status != "pending"
            or message.deleted_at is not None or message.attachment is None):
        raise RoomAccessError("Submission not found.", 404)
    return download_attachment(message.attachment)


@rooms_bp.patch("/<token>/administration/reports/<int:report_id>")
def resolve_report(token, report_id):
    room, member, _ = admin_room(token)
    report = room_record(RoomReport, room.id, report_id)
    if report.status != "pending":
        raise RoomAccessError("This report has already been reviewed.", 409)
    data = payload()
    decision = decide(data, {"remove", "dismiss"})
    reason = reason_text(data)
    message = report.message
    if decision == "remove":
        message.deleted_at = message.deleted_at or utc_now()
        message.pinned_at = None
        db.session.execute(db.update(RoomReport).where(
            RoomReport.message_id == message.id, RoomReport.status == "pending").values(status="removed"))
    else:
        report.status = "dismissed"
    record_action(room.id, member.user_id, "report." + decision, "message", message.id, reason)
    db.session.commit()
    if decision == "remove":
        discard_file(message.attachment)
        changed(room.id, message.group_id)
    return {"ok": True}
