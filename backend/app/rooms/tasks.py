from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from flask import request
from sqlalchemy import select

from . import rooms_bp
from .permissions import MODERATORS, RoomAccessError, require_room
from .work_sources import available_work, resolve_source, validate_source
from .workspace_routes import payload
from .moderation_services import record_action
from ..extensions import db
from ..contributions import credit
from ..models import RoomDeadline, RoomMember, RoomTask
from ..models.messaging import utc_now
from ..notifications.room_alerts import enqueue, invalidate

STATUSES = ("todo", "in_progress", "completed")
CATEGORIES = ("task", "milestone", "assignment", "quiz")


def string(value, field, limit, required=False):
    if not isinstance(value, str) or len(value.strip()) > limit or (required and not value.strip()):
        raise RoomAccessError(f"Enter {field} of up to {limit} characters.")
    return value.strip()


def can_edit(row, user, role):
    return user in (row.creator_id, row.assignee_id) or role in MODERATORS


def task_data(row, room, member, role):
    return {"id": row.id, "title": row.title, "description": row.description, "priority": row.priority,
            "status": row.status, "category": row.category, "assigneeId": row.assignee_id, "checklist": row.checklist,
            "dueAt": row.due_at.isoformat() + "Z" if row.due_at else None,
            "source": resolve_source(room, row.source),
            "canManage": not room.archived_at and (row.creator_id == member.user_id or role in MODERATORS),
            "canEdit": not room.archived_at and can_edit(row, member.user_id, role)}


def task_fields(room, data):
    result = {}
    for key, limit, required in (("title", 150, True), ("description", 3000, False)):
        if key in data:
            result[key] = string(data[key], "a " + key, limit, required)
    for key, options in (("status", STATUSES), ("priority", ("low", "medium", "high")), ("category", CATEGORIES)):
        if key in data:
            if data[key] not in options:
                raise RoomAccessError(f"Choose a valid {key}.")
            result[key] = data[key]
    if "assigneeId" in data:
        user = data["assigneeId"]
        if user is not None and (type(user) is not int or not 0 < user <= 2147483647
                                 or db.session.get(RoomMember, (room.id, user)) is None):
            raise RoomAccessError("Choose a current room member.")
        result["assignee_id"] = user
    if "dueAt" in data:
        raw = data["dueAt"]
        try:
            due = None
            if raw is not None:
                if not isinstance(raw, str) or len(raw) > 40:
                    raise ValueError()
                due = datetime.fromisoformat(raw.replace("Z", "+00:00"))
                if due.utcoffset() is None:
                    raise ValueError()
                due = due.astimezone(timezone.utc).replace(tzinfo=None, microsecond=0)
                if due > utc_now() + timedelta(days=366 * 5):
                    raise ValueError()
        except (ValueError, OverflowError):
            raise RoomAccessError("Choose a due date with a timezone within five years.") from None
        result["due_at"] = due
    if "checklist" in data:
        rows = data["checklist"]
        if not isinstance(rows, list) or len(rows) > 30:
            raise RoomAccessError("Use up to 30 checklist items.")
        checklist = []
        for row in rows:
            if not isinstance(row, dict) or type(row.get("checked")) is not bool:
                raise RoomAccessError("Enter a valid checklist item.")
            checklist.append({"text": string(row.get("text"), "checklist text", 200, True), "checked": row["checked"]})
        result["checklist"] = checklist
    if "source" in data:
        result["source"] = validate_source(room, data["source"])
    return result


def task_for(room, task_id):
    row = db.session.get(RoomTask, task_id) if 0 < task_id <= 2147483647 else None
    if row is None or row.room_id != room.id:
        raise RoomAccessError("Task not found.", 404)
    return row


def save_task(room, member, role, row, values):
    new = row.id is None
    previous = row.assignee_id
    previous_status = row.status
    for key, value in values.items():
        setattr(row, key, value)
    db.session.flush()
    target = row.assignee_id
    changed = set()
    if target and target != previous and target != member.user_id:
        if enqueue(room.id, target, f"assignment:{row.id}:{utc_now().isoformat()}",
                   "assignment", f"task:{row.id}", row.title, {"kind": "task", "id": row.id}):
            changed.add(target)
    record_action(room.id, member.user_id, 'task.create' if new else 'task.edit', 'task', row.id, 'Task saved.')
    if target != previous:
        record_action(room.id, member.user_id, 'task.assign', 'task', row.id, 'Assignment changed.')
    if row.status == 'completed' and previous_status != 'completed':
        credit(room.id, target or member.user_id, 'task', row.id, row.title)
    db.session.commit()
    invalidate(changed)
    return task_data(row, room, member, role)


@rooms_bp.get("/<token>/work-sources")
def work_sources(token):
    room, _, _ = require_room(token=token)
    return {"items": available_work(room, request.args.get("kind", ""))}


@rooms_bp.get("/<token>/tasks")
def list_tasks(token):
    room, member, role = require_room(token=token)
    before = request.args.get("before")
    query = select(RoomTask).where(RoomTask.room_id == room.id)
    if before:
        if not before.isascii() or not before.isdecimal() or len(before) > 10 or not 0 < int(before) <= 2147483647:
            raise RoomAccessError("Choose a valid task page.")
        query = query.where(RoomTask.id < int(before))
    rows = db.session.scalars(query.order_by(RoomTask.id.desc()).limit(101)).all()
    return {"tasks": [task_data(row, room, member, role) for row in rows[:100]],
            "next": rows[99].id if len(rows) > 100 else None}


@rooms_bp.get("/<token>/tasks/<int:task_id>")
def get_task(token, task_id):
    room, member, role = require_room(token=token)
    return task_data(task_for(room, task_id), room, member, role)


@rooms_bp.post("/<token>/tasks")
def create_task(token):
    room, member, role = require_room(token=token)
    values = task_fields(room, payload())
    if "title" not in values:
        raise RoomAccessError("Enter a title.")
    row = RoomTask(room_id=room.id, creator_id=member.user_id, description="", status="todo",
                   priority="medium", category="task", checklist=[])
    db.session.add(row)
    return save_task(room, member, role, row, values), 201


@rooms_bp.patch("/<token>/tasks/<int:task_id>")
def update_task(token, task_id):
    room, member, role = require_room(token=token)
    row = task_for(room, task_id)
    values = task_fields(room, payload())
    if not can_edit(row, member.user_id, role):
        raise RoomAccessError("You cannot edit this task.", 403)
    if row.creator_id != member.user_id and role not in MODERATORS and set(values) - {"checklist", "status"}:
        raise RoomAccessError("Assignees can edit the checklist and status.", 403)
    return save_task(room, member, role, row, values)


@rooms_bp.delete("/<token>/tasks/<int:task_id>")
def delete_task(token, task_id):
    room, member, role = require_room(token=token)
    row = task_for(room, task_id)
    if member.user_id != row.creator_id and role not in MODERATORS:
        raise RoomAccessError("You cannot delete this task.", 403)
    db.session.delete(row)
    db.session.commit()
    return {"ok": True}


@rooms_bp.get("/<token>/calendar")
def calendar(token):
    room, member, _ = require_room(token=token)
    try:
        start = datetime.strptime(request.args.get("month", ""), "%Y-%m")
        if not 2000 <= start.year <= 2200:
            raise ValueError()
        zone_name = request.args.get("zone", "UTC")
        if len(zone_name) > 64:
            raise ValueError()
        zone = ZoneInfo(zone_name)
    except (ValueError, ZoneInfoNotFoundError):
        raise RoomAccessError("Choose a calendar month and time zone.") from None
    end = (start + timedelta(days=32)).replace(day=1)
    start, end = [boundary.replace(tzinfo=zone).astimezone(timezone.utc).replace(tzinfo=None)
                  for boundary in (start, end)]
    from ..deadlines.routes import load_completions
    from ..moellim.sharing import room_deadlines_for

    entries = []
    for model, time, kind in ((RoomTask, RoomTask.due_at, "task"),
                              (RoomDeadline, RoomDeadline.due_at, "deadline")):
        query = room_deadlines_for(member.user_id, room.id) if kind == 'deadline' else select(model).where(model.room_id == room.id)
        rows = db.session.scalars(query.where(time >= start, time < end).order_by(time, model.id)).all()
        if kind == 'deadline':
            load_completions(rows, member.user_id)
        for row in rows:
            suffix = f"view={kind}s&{kind}={row.id}"
            entries.append({"id": row.id, "kind": kind, "title": row.title, "category": getattr(row, "category", kind),
                            "at": getattr(row, time.key).isoformat() + "Z",
                            "completed": (row.completed_at is not None or row._completion_status[1] is not None) if kind == "deadline" else row.status == "completed",
                            "url": f"/dashboard/rooms/{token}?{suffix}"})
    return {"items": sorted(entries, key=lambda row: row["at"])}


@rooms_bp.get("/<token>/notification-preferences")
def get_room_notifications(token):
    from ..models import RoomAlertSetting

    room, member, _ = require_room(token=token)
    return {"muted": db.session.get(RoomAlertSetting, (room.id, member.user_id)) is not None}


@rooms_bp.put("/<token>/notification-preferences")
def set_room_notifications(token):
    from ..models import RoomAlertSetting

    room, member, _ = require_room(token=token, allow_archived=True)
    muted = payload().get("muted")
    if type(muted) is not bool:
        raise RoomAccessError("Choose whether to mute this room.")
    setting = db.session.get(RoomAlertSetting, (room.id, member.user_id))
    if muted and setting is None:
        db.session.add(RoomAlertSetting(room_id=room.id, user_id=member.user_id))
    elif not muted and setting is not None:
        db.session.delete(setting)
    db.session.commit()
    invalidate({member.user_id})
    return {"muted": muted}

