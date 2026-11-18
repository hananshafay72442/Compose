"""Tasks created from video-note discussions."""

from __future__ import annotations

from flask import Blueprint, current_app, jsonify, request, g

from ...rooms.permissions import RoomAccessError as ApiError
from ...extensions import db
from ...models.video_workbench import TASK_PRIORITIES, TASK_STATUSES, Note, Recording, Task, utcnow
from ..serializers import task_to_dict
from ..utils import as_optional_int, clean_text, json_body, parse_due_date

bp = Blueprint("vw_tasks", __name__)


def _task_or_404(task_id: int) -> Task:
    task = db.session.get(Task, task_id)
    if task is None:
        raise ApiError("Task not found.", 404)
    return task


@bp.get("/tasks")
def list_tasks():
    query = Task.query.join(Note).join(Recording).filter(Recording.room_id == g.video_room.id)
    recording_id = request.args.get("recording_id")
    if recording_id:
        query = query.filter(
            Note.recording_id == as_optional_int(recording_id, "recording_id", minimum=1)
        )
    status = (request.args.get("status") or "").strip()
    if status:
        if status not in TASK_STATUSES:
            raise ApiError(f"'status' must be one of: {', '.join(TASK_STATUSES)}.")
        query = query.filter(Task.status == status)
    assignee = (request.args.get("assignee") or "").strip()
    if assignee:
        query = query.filter(Task.assignee == assignee)

    limit = as_optional_int(request.args.get("limit"), "limit", minimum=1) or 200
    limit = min(limit, current_app.config["MAX_PAGE_SIZE"])
    tasks = query.order_by(Task.created_at.desc()).limit(limit).all()
    return jsonify({"tasks": [task_to_dict(task) for task in tasks]})


@bp.get("/tasks/<int:task_id>")
def get_task(task_id: int):
    return jsonify({"task": task_to_dict(_task_or_404(task_id))})


@bp.patch("/tasks/<int:task_id>")
def update_task(task_id: int):
    task = _task_or_404(task_id)
    data = json_body()

    if "title" in data:
        task.title = clean_text(
            data.get("title"),
            "title",
            max_length=255,
            required=True,
        )
    if "description" in data:
        task.description = clean_text(
            data.get("description"),
            "description",
            max_length=current_app.config["MAX_NOTE_LENGTH"],
        )
    if "assignee" in data:
        task.assignee = clean_text(data.get("assignee"), "assignee", max_length=80)
    if "priority" in data:
        priority = clean_text(data.get("priority"), "priority", max_length=16)
        if priority not in TASK_PRIORITIES:
            raise ApiError(f"'priority' must be one of: {', '.join(TASK_PRIORITIES)}.")
        task.priority = priority
    if "due_date" in data:
        task.due_date = parse_due_date(data.get("due_date"))
    if "status" in data:
        status = clean_text(data.get("status"), "status", max_length=24)
        if status not in TASK_STATUSES:
            raise ApiError(f"'status' must be one of: {', '.join(TASK_STATUSES)}.")
        task.status = status
        task.completed_at = utcnow() if status == "completed" else None

    db.session.commit()
    return jsonify({"task": task_to_dict(task)})


@bp.delete("/tasks/<int:task_id>")
def delete_task(task_id: int):
    task = _task_or_404(task_id)
    db.session.delete(task)
    db.session.commit()
    return "", 204
