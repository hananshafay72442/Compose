from pathlib import Path
from uuid import uuid4

from flask import current_app, send_from_directory, send_file
from tempfile import SpooledTemporaryFile
from sqlalchemy import select
from ..upload_validation import validate_upload, UploadTooLarge
from werkzeug.utils import secure_filename

from ..extensions import db
from ..models.messaging import MessageAttachment, MessageAttachmentChunk, RoomMessage
from .services import MessagingError
from ..notifications.room_alerts import invalidate, message_alerts

MAX_FILE_BYTES = 10 * 1024 * 1024
FILE_TYPES = {
    "pdf": "application/pdf",
    "doc": "application/msword",
    "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "ppt": "application/vnd.ms-powerpoint",
    "pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "xls": "application/vnd.ms-excel",
    "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "txt": "text/plain",
    "csv": "text/csv",
    "png": "image/png",
    "jpg": "image/jpeg",
    "jpeg": "image/jpeg",
}


def upload_directory():
    return Path(current_app.config.get("MESSAGING_UPLOAD_DIR", Path(current_app.instance_path) / "uploads"))


def download_attachment(attachment):
    data = SpooledTemporaryFile(max_size=1024*1024, mode='w+b')
    try:
        rows = db.session.scalars(select(MessageAttachmentChunk.data).where(
            MessageAttachmentChunk.attachment_id == attachment.id).order_by(
            MessageAttachmentChunk.number).execution_options(yield_per=1))
        try:
            for chunk in rows:
                data.write(chunk)
        finally:
            rows.close()
        if data.tell() == 0:
            data.close()
            # Existing local attachments remain readable wherever their files still exist.
            response = send_from_directory(upload_directory().resolve(), attachment.stored_name,
                as_attachment=True, download_name=attachment.original_name, mimetype=attachment.mime_type)
        else:
            if data.tell() != attachment.size_bytes:
                raise MessagingError('Attachment storage is incomplete.', 503)
            data.seek(0)
            response = send_file(data, as_attachment=True, download_name=attachment.original_name,
                                 mimetype=attachment.mime_type, conditional=False)
            response.content_length = attachment.size_bytes
            response.call_on_close(data.close)
        response.headers['X-Content-Type-Options'] = 'nosniff'
        response.headers['Cache-Control'] = 'private, no-store'
        return response
    except BaseException:
        data.close()
        raise


def discard_stored_file(stored_name):
    try:
        (upload_directory() / stored_name).unlink(missing_ok=True)
    except OSError:
        current_app.logger.exception("Could not remove attachment file from storage")


def discard_file(attachment):
    if attachment:
        db.session.execute(db.delete(MessageAttachmentChunk).where(MessageAttachmentChunk.attachment_id == attachment.id))
        db.session.commit()
        discard_stored_file(attachment.stored_name)


def save_file_message(directory, upload, room_id, group_id, user_id, body, reply_to_id=None, mentions=None,
                      *, pending=False, remaining_bytes=None):
    if upload is None or not upload.filename:
        raise MessagingError("Choose a file to upload.")

    stem, dot, extension = upload.filename.rpartition(".")
    extension = extension.lower()
    if not dot or extension not in FILE_TYPES:
        raise MessagingError("This file type is not allowed.")
    safe_stem = secure_filename(stem)[:255 - len(extension) - 1] or "file"
    Path(directory).mkdir(parents=True, exist_ok=True)
    try:
        validate_upload(upload.stream, extension)
    except ValueError as error:
        raise MessagingError(str(error), 413 if isinstance(error, UploadTooLarge) else 400) from error

    try:
        message = RoomMessage(room_id=room_id, group_id=group_id, sender_id=user_id, kind='file', body=body,
            reply_to_id=reply_to_id, mentions=mentions or [], review_status='pending' if pending else 'published')
        message.attachment = MessageAttachment(original_name=f'{safe_stem}.{extension}',
            stored_name=f'{uuid4().hex}.{extension}', mime_type=FILE_TYPES[extension], size_bytes=0)
        db.session.add(message)
        db.session.flush()
        size = 0
        for number in range((MAX_FILE_BYTES // (512*1024)) + 1):
            chunk = upload.stream.read(512*1024)
            if not chunk:
                break
            size += len(chunk)
            if size > MAX_FILE_BYTES:
                raise MessagingError('Files must be 10 MB or smaller.', 413)
            if remaining_bytes is not None and size > remaining_bytes:
                raise MessagingError('This room has reached its file storage limit.', 413)
            db.session.add(MessageAttachmentChunk(attachment_id=message.attachment.id, number=number, data=chunk))
        if not size:
            raise MessagingError('The file is empty.')
        message.attachment.size_bytes = size
        from ..rooms.moderation_services import record_action
        record_action(room_id, user_id, 'file.upload', 'file', message.attachment.id, 'File uploaded.')
        alerts = message_alerts(message) if not pending else ()
        payload = message.to_dict()
        db.session.commit()
    except Exception:
        db.session.rollback()
        raise
    invalidate(alerts)
    return payload
