from flask import Blueprint, g, request

from ..extensions import db, socketio
from ..models import User
from ..models.video_workbench import Recording, Note, Task
from ..rooms.permissions import MODERATORS, RoomAccessError, require_room
from ..rooms.permission_policy import room_permission

video_bp = Blueprint("video_workbench", __name__, url_prefix="/api/room/<token>/video")


@video_bp.url_value_preprocessor
def room_token(_endpoint, values):
    g.video_token = values.pop("token")


@video_bp.before_request
def authorize():
    room, member, role = require_room(token=g.video_token)
    g.video_room, g.video_user = room, db.session.get(User, member.user_id)
    args = request.view_args or {}
    recording = None
    note = None
    if "recording_id" in args:
        recording = db.session.get(Recording, args["recording_id"])
    elif "note_id" in args:
        note = db.session.get(Note, args["note_id"])
        recording = note.recording if note else None
    elif "task_id" in args:
        task = db.session.get(Task, args["task_id"])
        recording = task.source_note.recording if task else None
    if args and (recording is None or recording.room_id != room.id):
        raise RoomAccessError("Recording, note or task not found.", 404)
    g.video_recording = recording
    if request.method not in {"GET", "HEAD"}:
        if request.endpoint.endswith(".delete_recording"):
            if role not in MODERATORS:
                raise RoomAccessError("Only room admins can delete videos.", 403)
        elif request.endpoint.endswith("resolve_recording"):
            if not room_permission(room, role, "share_videos", member=member):
                raise RoomAccessError("Video sharing is restricted to room admins or paused.", 403)
        elif not room_permission(room, role, "restricted_messages", member=member):
            raise RoomAccessError("Your room permissions do not allow discussion changes.", 403)
        if note and (request.method in {"PATCH", "DELETE"} or request.path.endswith(("/link-document", "/resolve"))) and note.author_id != member.user_id and role not in MODERATORS:
            raise RoomAccessError("Only the author or a room admin can change this note.", 403)


@video_bp.errorhandler(RoomAccessError)
def access_error(error):
    return {"error": str(error)}, error.status


@video_bp.after_request
def invalidate(response):
    response.headers["Cache-Control"] = "private, no-store"
    if request.method not in {"GET", "HEAD"} and response.status_code < 400 and hasattr(g, "video_room"):
        socketio.emit("room:changed", {"area": "video"}, to=f"workspace:{g.video_room.id}")
    return response


from .api import recordings, notes, tasks
for blueprint in (recordings.bp, notes.bp, tasks.bp):
    video_bp.register_blueprint(blueprint)
