"""Recording registry endpoints (video + version)."""

from __future__ import annotations

from flask import Blueprint, current_app, jsonify, request, g
from sqlalchemy.exc import IntegrityError
from sqlalchemy import select, func, case

from ...rooms.permissions import RoomAccessError as ApiError
from ...extensions import db
from ...models.video_workbench import Recording, Note, utcnow
from ..serializers import recording_to_dict
from ..utils import as_optional_int, clean_text, json_body

bp = Blueprint("vw_recordings", __name__)


@bp.get("/recordings")
def list_recordings():
    query = Recording.query.filter_by(room_id=g.video_room.id)
    external_id = request.args.get("external_id")
    room_id = g.video_room.id
    if external_id:
        query = query.filter(Recording.external_id == external_id)
    if room_id:
        query = query.filter(Recording.room_id == room_id)

    limit = as_optional_int(
        request.args.get("limit"),
        "limit",
        minimum=1,
    ) or 100
    limit = min(limit, current_app.config["MAX_PAGE_SIZE"])
    recordings = query.order_by(Recording.updated_at.desc()).limit(limit).all()
    ids = [item.id for item in recordings]
    counts = {row[0]: (row[1], row[2]) for row in db.session.execute(
        select(Note.recording_id, func.count(), func.sum(case((Note.resolved.is_(False), 1), else_=0)))
        .where(Note.recording_id.in_(ids), Note.parent_id.is_(None)).group_by(Note.recording_id))}
    return jsonify({"recordings": [recording_to_dict(item, note_count=counts.get(item.id, (0, 0))[0],
        open_note_count=counts.get(item.id, (0, 0))[1]) for item in recordings]})


@bp.post("/recordings/resolve")
def resolve_recording():
    """Get or create a recording for an external id + version.

    The frontend calls this after a video URL is loaded.  Sending ``version``
    keeps discussions separate when a replacement cut is uploaded.
    """
    data = json_body()
    external_id = clean_text(
        data.get("external_id"),
        "external_id",
        max_length=128,
        required=True,
    )
    version = as_optional_int(data.get("version"), "version", minimum=1) or 1
    title = clean_text(data.get("title"), "title", max_length=255)
    source_url = clean_text(data.get("source_url"), "source_url", max_length=1000)
    room_id = g.video_room.id
    duration_seconds = as_optional_int(
        data.get("duration_seconds"),
        "duration_seconds",
        minimum=0,
    )

    import re
    from urllib.parse import urlparse, parse_qs
    parsed = urlparse(source_url or "")
    video_id = parsed.path.strip("/") if parsed.hostname == "youtu.be" else (
        parsed.path.strip("/").split("/")[-1] if parsed.path.startswith(("/shorts/", "/embed/")) else parse_qs(parsed.query).get("v", [None])[0])
    if parsed.scheme not in {"https", "http"} or parsed.hostname not in {"youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"} or not re.fullmatch(r"[A-Za-z0-9_-]{11}", external_id) or video_id != external_id:
        raise ApiError("Share a valid YouTube link matching the video.")
    source_url = "https://www.youtube.com/watch?v=" + external_id
    recording = Recording.query.filter_by(room_id=room_id, external_id=external_id, version=version).first()
    created = False

    if recording is None:
        recording = Recording(
            external_id=external_id,
            version=version,
            title=title or f"Recording {external_id}",
            source_url=source_url,
            room_id=room_id, shared_by=g.video_user.id,
            duration_seconds=duration_seconds,
        )
        db.session.add(recording)
        created = True
    else:
        if title:
            recording.title = title
        if source_url:
            recording.source_url = source_url
        if room_id:
            recording.room_id = room_id
        if duration_seconds is not None:
            recording.duration_seconds = duration_seconds
        recording.updated_at = utcnow()

    try:
        db.session.commit()
    except IntegrityError:
        # Another request created the same recording between our SELECT and
        # INSERT (for example when two members load the same link).
        db.session.rollback()
        recording = Recording.query.filter_by(room_id=room_id, external_id=external_id, version=version).first()
        if recording is None:
            raise ApiError("Could not create the recording.", 409) from None
        created = False

    payload = recording_to_dict(recording)
    payload["created"] = created
    return jsonify({"recording": payload}), 201 if created else 200


@bp.get("/recordings/<int:recording_id>")
def get_recording(recording_id: int):
    recording = db.session.get(Recording, recording_id)
    if recording is None:
        raise ApiError("Recording not found.", 404)
    return jsonify({"recording": recording_to_dict(recording)})
