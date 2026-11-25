"""Timestamped notes, replies, resolutions and discussion links."""

from __future__ import annotations

from flask import Blueprint, current_app, jsonify, request, g
from sqlalchemy import or_, select
from sqlalchemy.orm import selectinload

from ...rooms.permissions import RoomAccessError as ApiError
from ...rooms.work_sources import validate_source
from ...models import RoomMember, User
from ...notifications.room_alerts import enqueue, invalidate
from ...extensions import db
from ...contributions import credit
from ...models.video_workbench import (
    NOTE_KINDS,
    TASK_PRIORITIES,
    Note,
    Recording,
    Task,
    utcnow,
)
from ..serializers import note_to_dict, recording_to_dict, task_to_dict
from ..utils import (
    as_bool,
    as_int,
    as_optional_int,
    clean_text,
    extract_mentions,
    json_body,
    parse_due_date,
)

bp = Blueprint("vw_notes", __name__)


# ---------------------------------------------------------------------------
# helpers
# ---------------------------------------------------------------------------

def _recording_or_404(recording_id: int) -> Recording:
    recording = db.session.get(Recording, recording_id)
    if recording is None:
        raise ApiError("Recording not found.", 404)
    return recording


def _note_or_404(note_id: int) -> Note:
    note = db.session.get(Note, note_id)
    if note is None:
        raise ApiError("Note not found.", 404)
    return note


def _create_note(
    recording: Recording,
    data: dict,
    *,
    parent: Note | None = None,
) -> Note:
    author = clean_text(
        data.get("author", data.get("author_name")),
        "author",
        max_length=current_app.config["MAX_AUTHOR_LENGTH"],
    ) or "Anonymous"
    author_id = data["author_id"]

    title = clean_text(
        data.get("title"),
        "title",
        max_length=current_app.config["MAX_TITLE_LENGTH"],
    )
    content = clean_text(
        data.get("content"),
        "content",
        max_length=current_app.config["MAX_NOTE_LENGTH"],
        required=True,
    )

    time_value = data.get("time", data.get("timestamp_seconds", 0))
    timestamp = as_int(time_value, "time", minimum=0, default=0)

    kind = clean_text(data.get("kind"), "kind", max_length=16) or "note"
    if kind not in NOTE_KINDS:
        raise ApiError(f"'kind' must be one of: {', '.join(NOTE_KINDS)}.")

    note = Note(
        recording_id=recording.id,
        parent=parent,
        author_name=author,
        author_id=author_id,
        title=title,
        content=content,
        kind=kind,
        timestamp_seconds=timestamp,
        mentions=extract_mentions(content, data.get("mentions")),
        resolved=False,
    )
    recording.updated_at = utcnow()
    db.session.add(note)
    db.session.flush()
    original = parent or note
    recipients = {}
    mentioned = extract_mentions(content)
    if mentioned:
        members = db.session.scalars(select(User).join(RoomMember).where(RoomMember.room_id == recording.room_id)).all()
        for handle in mentioned[:20]:
            matches = [user.id for user in members if handle.casefold() in {
                user.name.casefold(), user.name.split()[0].casefold() if user.name.split() else ""
            }]
            if len(matches) == 1:
                recipients[matches[0]] = "mention"
    if parent and parent.author_id and db.session.get(RoomMember, (recording.room_id, parent.author_id)):
        recipients.setdefault(parent.author_id, "reply")
    alerts = {user for user, event in recipients.items() if user != author_id and enqueue(
        recording.room_id, user, f"video-note:{note.id}", event, f"video-note:{original.id}",
        f"{author} {'mentioned you' if event == 'mention' else 'replied to you'} in a video discussion",
        {"kind": "video-note", "id": original.id})}
    if parent is None:
        credit(recording.room_id,author_id,'video-note',note.id,title or 'Video note')
    db.session.commit()
    invalidate(alerts)
    db.session.refresh(note)
    return note


def _validate_status(value: str | None) -> str:
    status = (value or "all").lower()
    if status not in {"all", "open", "resolved"}:
        raise ApiError("'status' must be one of: all, open, resolved.")
    return status


def _validate_kind(value: str | None) -> str | None:
    if not value or value == "all":
        return None
    if value not in NOTE_KINDS:
        raise ApiError(f"'kind' must be one of: {', '.join(NOTE_KINDS)}.")
    return value


def _filtered_threads(recording_id: int):
    query = Note.query.filter(Note.recording_id == recording_id, Note.parent_id.is_(None))

    author = (request.args.get("author") or "").strip()
    if author and author != "all":
        query = query.filter(
            or_(
                Note.author_name == author,
                Note.replies.any(Note.author_name == author),
            )
        )

    status = _validate_status(request.args.get("status"))
    if status == "open":
        query = query.filter(Note.resolved.is_(False))
    elif status == "resolved":
        query = query.filter(Note.resolved.is_(True))

    kind = _validate_kind(request.args.get("kind"))
    if kind:
        query = query.filter(Note.kind == kind)

    term = (request.args.get("q") or "").strip()
    if term:
        like = f"%{term}%"
        query = query.filter(
            or_(
                Note.title.ilike(like),
                Note.content.ilike(like),
                Note.author_name.ilike(like),
                Note.replies.any(
                    or_(
                        Note.content.ilike(like),
                        Note.title.ilike(like),
                        Note.author_name.ilike(like),
                    )
                ),
            )
        )
    return query


def _parse_paging() -> tuple[int, int]:
    limit = as_optional_int(request.args.get("limit"), "limit", minimum=1) or 200
    offset = as_optional_int(request.args.get("offset"), "offset", minimum=0) or 0
    return min(limit, current_app.config["MAX_PAGE_SIZE"]), offset


def _default_task_title(note: Note) -> str:
    label = (note.title or note.content).strip().splitlines()[0][:120]
    return f"Follow up: {label}" if label else f"Follow up on note {note.id}"


# ---------------------------------------------------------------------------
# collection endpoints
# ---------------------------------------------------------------------------

@bp.get("/recordings/<int:recording_id>/notes")
def list_recording_notes(recording_id: int):
    recording = _recording_or_404(recording_id)
    query = _filtered_threads(recording_id).options(selectinload(Note.tasks), selectinload(Note.replies).selectinload(Note.tasks))
    total = query.count()
    limit, offset = _parse_paging()
    notes = (
        query.order_by(Note.timestamp_seconds.asc(), Note.id.asc())
        .offset(offset)
        .limit(limit)
        .all()
    )

    authors = (
        db.session.execute(
            db.select(Note.author_name)
            .where(Note.recording_id == recording_id)
            .distinct()
            .order_by(Note.author_name.asc())
        )
        .scalars()
        .all()
    )
    all_threads = Note.query.filter(
        Note.recording_id == recording_id,
        Note.parent_id.is_(None),
    ).all()
    open_count = sum(1 for item in all_threads if not item.resolved)

    return jsonify(
        {
            "recording": recording_to_dict(recording, note_count=len(all_threads), open_note_count=open_count),
            "notes": [note_to_dict(note) for note in notes],
            "count": len(notes),
            "total": total,
            "authors": authors,
            "open_count": open_count,
            "resolved_count": len(all_threads) - open_count,
        }
    )


@bp.post("/recordings/<int:recording_id>/notes")
def create_recording_note(recording_id: int):
    recording = _recording_or_404(recording_id)
    note = _create_note(recording, json_body())
    return jsonify({"note": note_to_dict(note)}), 201


@bp.get("/notes")
def list_notes():
    """Cross-recording list used by the search/activity views after merging."""
    query = Note.query.filter(Note.parent_id.is_(None))
    recording_id = request.args.get("recording_id")
    if recording_id:
        query = _filtered_threads(as_int(recording_id, "recording_id", minimum=1))
    else:
        author = (request.args.get("author") or "").strip()
        if author and author != "all":
            query = query.filter(Note.author_name == author)
        status = _validate_status(request.args.get("status"))
        if status == "open":
            query = query.filter(Note.resolved.is_(False))
        elif status == "resolved":
            query = query.filter(Note.resolved.is_(True))

        kind = _validate_kind(request.args.get("kind"))
        if kind:
            query = query.filter(Note.kind == kind)

        term = (request.args.get("q") or "").strip()
        if term:
            like = f"%{term}%"
            query = query.filter(
                or_(
                    Note.title.ilike(like),
                    Note.content.ilike(like),
                    Note.author_name.ilike(like),
                )
            )

    query = query.join(Recording).filter(Recording.room_id == g.video_room.id)
    limit, offset = _parse_paging()
    notes = (
        query.order_by(Note.created_at.desc()).offset(offset).limit(limit).all()
    )
    return jsonify({"notes": [note_to_dict(note) for note in notes], "count": len(notes)})


# ---------------------------------------------------------------------------
# single note endpoints
# ---------------------------------------------------------------------------

@bp.get("/notes/<int:note_id>")
def get_note(note_id: int):
    return jsonify({"note": note_to_dict(_note_or_404(note_id))})


@bp.patch("/notes/<int:note_id>")
def update_note(note_id: int):
    note = _note_or_404(note_id)
    data = json_body()

    if "title" in data:
        note.title = clean_text(
            data.get("title"),
            "title",
            max_length=current_app.config["MAX_TITLE_LENGTH"],
        )
    if "content" in data:
        note.content = clean_text(
            data.get("content"),
            "content",
            max_length=current_app.config["MAX_NOTE_LENGTH"],
            required=True,
        )
        note.mentions = extract_mentions(note.content, data.get("mentions"))
    if "kind" in data:
        kind = clean_text(data.get("kind"), "kind", max_length=16)
        if kind not in NOTE_KINDS:
            raise ApiError(f"'kind' must be one of: {', '.join(NOTE_KINDS)}.")
        note.kind = kind
    if "time" in data or "timestamp_seconds" in data:
        note.timestamp_seconds = as_int(
            data.get("time", data.get("timestamp_seconds")),
            "time",
            minimum=0,
        )
    if "resolved" in data:
        resolved = as_bool(data.get("resolved"), "resolved")
        note.resolved = resolved
        note.resolved_at = utcnow() if resolved else None
        note.resolved_by = (
            clean_text(data.get("resolved_by"), "resolved_by", max_length=80)
            if resolved
            else None
        )

    note.updated_at = utcnow()
    db.session.commit()
    return jsonify({"note": note_to_dict(note)})


@bp.delete("/notes/<int:note_id>")
def delete_note(note_id: int):
    note = _note_or_404(note_id)
    db.session.delete(note)
    db.session.commit()
    return "", 204


@bp.post("/notes/<int:note_id>/resolve")
def resolve_note(note_id: int):
    note = _note_or_404(note_id)
    data = json_body()
    resolved = as_bool(data.get("resolved"), "resolved", default=True)

    note.resolved = resolved
    note.resolved_at = utcnow() if resolved else None
    note.resolved_by = (
        clean_text(data.get("resolved_by"), "resolved_by", max_length=80)
        if resolved
        else None
    )
    note.updated_at = utcnow()
    db.session.commit()
    return jsonify({"note": note_to_dict(note)})


@bp.post("/notes/<int:note_id>/replies")
def create_reply(note_id: int):
    note = _note_or_404(note_id)
    # Replies are kept one level deep: replying to a reply attaches to its
    # parent thread, which keeps the discussion panel easy to scan.
    parent = note.parent or note
    data = json_body()
    data.setdefault("time", parent.timestamp_seconds)
    data.setdefault("kind", "note")
    reply = _create_note(parent.recording, data, parent=parent)
    return jsonify({"note": note_to_dict(reply)}), 201


@bp.post("/notes/<int:note_id>/link-document")
def link_document(note_id: int):
    note = _note_or_404(note_id)
    data = json_body()
    document_id = clean_text(data.get("document_id"), "document_id", max_length=128)
    document_label = clean_text(data.get("document_label"), "document_label", max_length=255)
    if "shared_document_id" in data:
        did = data["shared_document_id"]
        validate_source(g.video_room, {"kind": "document", "id": did})
        document_id = f"doc:{did}"
        document_label = None
    elif "attachment_id" in data:
        attachment_id = data["attachment_id"]
        validate_source(g.video_room, {"kind": "file", "id": attachment_id})
        document_id = f"file:{attachment_id}"
        document_label = None
    elif document_id and document_id.startswith(("file:", "doc:")):
        raise ApiError("Select a shared room file.")

    if not document_id and not document_label:
        raise ApiError("Provide 'document_id' or 'document_label'.")

    note.document_id = document_id
    note.document_label = document_label or document_id
    note.updated_at = utcnow()
    db.session.commit()
    return jsonify({"note": note_to_dict(note)})


@bp.delete("/notes/<int:note_id>/link-document")
def unlink_document(note_id: int):
    note = _note_or_404(note_id)
    note.document_id = None
    note.document_label = None
    note.updated_at = utcnow()
    db.session.commit()
    return jsonify({"note": note_to_dict(note)})


@bp.post("/notes/<int:note_id>/task")
def create_task_from_note(note_id: int):
    note = _note_or_404(note_id)
    data = json_body()

    title = clean_text(
        data.get("title"),
        "title",
        max_length=255,
    ) or _default_task_title(note)
    description = clean_text(
        data.get("description"),
        "description",
        max_length=current_app.config["MAX_NOTE_LENGTH"],
    ) or note.content
    assignee = clean_text(data.get("assignee"), "assignee", max_length=80)
    priority = clean_text(data.get("priority"), "priority", max_length=16) or "medium"
    if priority not in TASK_PRIORITIES:
        raise ApiError(f"'priority' must be one of: {', '.join(TASK_PRIORITIES)}.")
    status = clean_text(data.get("status"), "status", max_length=24) or "todo"
    if status not in {"todo", "in_progress", "completed"}:
        raise ApiError("'status' must be one of: todo, in_progress, completed.")
    due_date = parse_due_date(data.get("due_date"))

    task = Task(
        title=title,
        description=description,
        assignee=assignee,
        status=status,
        priority=priority,
        due_date=due_date,
        source_note_id=note.id,
    )
    if status == "completed":
        task.completed_at = utcnow()
    note.updated_at = utcnow()
    db.session.add(task)
    db.session.commit()
    db.session.refresh(task)
    return jsonify({"task": task_to_dict(task), "note": note_to_dict(note)}), 201


