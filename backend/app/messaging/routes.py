import json
from pathlib import Path

from flask import current_app, request, send_from_directory
from sqlalchemy import select

from . import messaging_bp
from .events import changed
from .file_rules import MAX_FILE_BYTES, save_file_message
from .services import MessagingError, message_context, message_query, save_text, validate_body
from ..rooms.permissions import MODERATORS, require_group
from ..extensions import db
from ..models.messaging import MessageAttachment, RoomMessage, utc_now


@messaging_bp.errorhandler(MessagingError)
def messaging_error(error):
    return {"error": str(error)}, error.status


@messaging_bp.errorhandler(413)
def too_large(_error):
    return {"error": "Files must be 10 MB or smaller."}, 413


@messaging_bp.after_request
def no_cache(response):
    response.headers["Cache-Control"] = "private, no-store"
    return response



def payload():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise MessagingError("Send a JSON object.")
    return data


ROOT = "/rooms/<int:room_id>/groups/<int:group_id>/messages"


@messaging_bp.get(ROOT)
def history(room_id, group_id):
    require_group(room_id, group_id)
    query = message_query(room_id, group_id)
    before = request.args.get("before")
    if before is not None:
        if len(before) > 10 or not before.isascii() or not before.isdigit() or not 0 < int(before) <= 2147483647:
            raise MessagingError("Invalid history cursor.")
        query = query.where(RoomMessage.id < int(before))
    rows = db.session.scalars(query.order_by(RoomMessage.id.desc()).limit(51)).all()
    return {"messages": [row.to_dict() for row in reversed(rows[:50])], "hasMore": len(rows) > 50}


@messaging_bp.post(ROOT)
def send(room_id, group_id):
    room, member, role, group = require_group(room_id, group_id, writing=True)
    data = payload()
    message = save_text(room_id, group_id, member.user_id, data.get("body"), data.get("clientId"),
                        data.get('replyToId'), data.get('mentionIds'))
    changed(room_id, group_id)
    return message, 201


@messaging_bp.post(ROOT + "/upload")
def upload(room_id, group_id):
    room, member, role, group = require_group(room_id, group_id, writing=True, uploading=True)
    request.max_content_length = min(request.max_content_length or MAX_FILE_BYTES + 65536,
                                     MAX_FILE_BYTES + 65536)
    body = validate_body(request.form.get("body"), optional=True)
    raw_reply = request.form.get('replyToId')
    try:
        if raw_reply and (not raw_reply.isascii() or not raw_reply.isdigit() or len(raw_reply) > 10):
            raise ValueError()
        raw_mentions = request.form.get('mentionIds', '[]')
        if len(raw_mentions) > 1000:
            raise ValueError()
        mention_ids = json.loads(raw_mentions)
    except (ValueError, TypeError):
        raise MessagingError('Invalid reply or room tags.') from None
    context = message_context(room_id, group_id, body, int(raw_reply) if raw_reply else None, mention_ids)
    directory = current_app.config.get("MESSAGING_UPLOAD_DIR", str(Path(current_app.instance_path) / "uploads"))
    message = save_file_message(directory, request.files.get("file"), room_id, group_id, member.user_id, body, **context)
    changed(room_id, group_id)
    return message, 201


@messaging_bp.delete(ROOT + "/<int:message_id>")
def delete(room_id, group_id, message_id):
    room, member, role, group = require_group(room_id, group_id)
    message = db.session.scalar(message_query(room_id, group_id).where(RoomMessage.id == message_id))
    if message is None:
        raise MessagingError("Message not found.", 404)
    if message.sender_id != member.user_id and role not in MODERATORS:
        raise MessagingError("You cannot delete someone else's message.", 403)
    message.deleted_at = utc_now()
    db.session.commit()
    changed(room_id, group_id)
    return {"ok": True}


@messaging_bp.get(ROOT + "/files/<int:attachment_id>")
def download(room_id, group_id, attachment_id):
    require_group(room_id, group_id)
    attachment = db.session.scalar(select(MessageAttachment).join(RoomMessage).where(
        MessageAttachment.id == attachment_id, RoomMessage.room_id == room_id,
        RoomMessage.group_id == group_id, RoomMessage.deleted_at.is_(None)))
    if attachment is None:
        raise MessagingError("Attachment not found.", 404)
    directory = Path(current_app.config.get("MESSAGING_UPLOAD_DIR", str(Path(current_app.instance_path) / "uploads"))).resolve()
    response = send_from_directory(directory, attachment.stored_name, as_attachment=True,
                                   download_name=attachment.original_name, mimetype=attachment.mime_type)
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response

