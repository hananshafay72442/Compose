"""JSON serialisers used by all API blueprints."""

from __future__ import annotations

from datetime import date, datetime
from typing import Any

from ..models.video_workbench import Note, Recording, Task
from ..models import MessageAttachment, RoomMessage, RoomDocument, Room
from ..extensions import db
from sqlalchemy import select


def _iso(value: datetime | date | None) -> str | None:
    if value is None:
        return None
    if isinstance(value, datetime):
        return value.replace(microsecond=0).isoformat() + "Z"
    return value.isoformat()


def task_to_dict(task: Task) -> dict[str, Any]:
    source = task.source_note
    return {
        "id": task.id,
        "title": task.title,
        "description": task.description,
        "assignee": task.assignee,
        "status": task.status,
        "priority": task.priority,
        "due_date": _iso(task.due_date),
        "source_note_id": task.source_note_id,
        "source_note_time": source.timestamp_seconds if source else None,
        "created_at": _iso(task.created_at),
        "completed_at": _iso(task.completed_at),
    }


def note_to_dict(note: Note, *, include_replies: bool = True) -> dict[str, Any]:
    document = None
    if note.document_id or note.document_label:
        document = {"id": note.document_id, "label": note.document_label}
        if note.document_id and note.document_id.startswith("doc:"):
            value = note.document_id[4:]
            item = db.session.get(RoomDocument,int(value)) if value.isascii() and value.isdecimal() and len(value)<=10 and 0<int(value)<=2147483647 else None
            if item and item.room_id==note.recording.room_id:
                room=db.session.get(Room,item.room_id)
                document.update(label=item.title,url=f"/dashboard/rooms/{room.token}?view=documents&document={item.id}")
            else:
                document.update(label="Shared document unavailable")
        elif note.document_id and note.document_id.startswith("file:"):
            _, _, value = note.document_id.partition(":")
            item = db.session.execute(select(MessageAttachment, RoomMessage).join(RoomMessage).where(
                MessageAttachment.id == int(value), RoomMessage.room_id == note.recording.room_id,
                RoomMessage.review_status == "published", RoomMessage.deleted_at.is_(None))).first() if (
                    value.isascii() and value.isdecimal() and len(value) <= 10 and 0 < int(value) <= 2147483647) else None
            if item:
                attachment, message = item
                document.update(label=attachment.original_name,
                    url=f"/api/rooms/{message.room_id}/groups/{message.group_id}/messages/files/{attachment.id}")
            else:
                document.update(label="Shared document unavailable")

    data: dict[str, Any] = {
        "id": note.id,
        "recording_id": note.recording_id,
        "parent_id": note.parent_id,
        "author": note.author_name,
        "author_id": note.author_id,
        "title": note.title,
        "content": note.content,
        "kind": note.kind,
        "time": note.timestamp_seconds,
        # Alias used by the proposal/acceptance check ("stored at 540 seconds").
        "timestamp_seconds": note.timestamp_seconds,
        "mentions": list(note.mentions or []),
        "resolved": bool(note.resolved),
        "resolved_at": _iso(note.resolved_at),
        "resolved_by": note.resolved_by,
        "document": document,
        "tasks": [task_to_dict(task) for task in note.tasks],
        "reply_count": len(note.replies or []) if note.parent_id is None else 0,
        "created_at": _iso(note.created_at),
        "updated_at": _iso(note.updated_at),
    }

    if include_replies:
        data["replies"] = [note_to_dict(reply, include_replies=False) for reply in note.replies]
    return data


def recording_to_dict(
    recording: Recording,
    *,
    note_count: int | None = None,
    open_note_count: int | None = None,
) -> dict[str, Any]:
    top_level_notes = [note for note in recording.notes if note.parent_id is None] if note_count is None or open_note_count is None else []
    if note_count is None:
        note_count = len(top_level_notes)
    if open_note_count is None:
        open_note_count = sum(1 for note in top_level_notes if not note.resolved)

    return {
        "id": recording.id,
        "external_id": recording.external_id,
        "source_url": recording.source_url,
        "title": recording.title,
        "version": recording.version,
        "room_id": recording.room_id,
        "duration_seconds": recording.duration_seconds,
        "note_count": note_count,
        "open_note_count": open_note_count,
        "created_at": _iso(recording.created_at),
        "updated_at": _iso(recording.updated_at),
    }
