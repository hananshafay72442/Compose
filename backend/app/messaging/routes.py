import json
import re
from datetime import timedelta
from flask import request
from sqlalchemy import select
from sqlalchemy.orm import joinedload

from . import messaging_bp
from .events import changed
from .receipts import history_receipt, record_views, seen_by
from .file_rules import MAX_FILE_BYTES, discard_file, download_attachment, save_file_message, upload_directory
from .services import MessagingError, message_context, message_query, published_messages, save_text, validate_body
from ..rooms.permissions import MODERATORS, require_group
from ..rooms.moderation_services import reason_text, record_action, storage_used
from ..rooms.work_sources import resolve_sources, validate_source
from ..extensions import db
from ..models import RoomMember, RoomReport, User
from ..models.messaging import MessageAttachment, MessageReaction, RoomMessage, utc_now


@messaging_bp.errorhandler(MessagingError)
def messaging_error(error):
    db.session.rollback()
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


EDIT_WINDOW = timedelta(minutes=15)
REACTIONS = ("👍", "❤️", "😂", "😮", "😢", "🙏")

ROOT = "/rooms/<int:room_id>/groups/<int:group_id>/messages"
PIN_LIMIT = 3


def pinned_query(room_id, group_id):
    return (published_messages(room_id, group_id).where(RoomMessage.pinned_at.is_not(None))
            .order_by(RoomMessage.pinned_at.desc(), RoomMessage.id.desc()).limit(PIN_LIMIT))


def pin_previews(room, group_id):
    rows = db.session.scalars(pinned_query(room.id, group_id).options(
        joinedload(RoomMessage.sender), joinedload(RoomMessage.attachment))).all()
    sources = resolve_sources(room, (row.work_source for row in rows if row.kind == 'share'))
    previews = []
    for row in rows:
        text = row.body
        if not text and row.attachment:
            text = row.attachment.original_name
        if not text and row.work_source:
            text = sources.get((row.work_source['kind'], row.work_source['id']), {}).get('title')
        previews.append({'id': row.id, 'senderName': row.sender.name, 'text': (text or 'Shared item')[:240]})
    return previews


@messaging_bp.put(ROOT + "/<int:message_id>/pin")
def pin_message(room_id, group_id, message_id):
    room, _, _, _ = require_group(room_id, group_id, writing=True)
    pinned = payload().get('pinned')
    if type(pinned) is not bool:
        raise MessagingError('Pinned must be true or false.')
    # Group writes hold the room lock. Use current reads for concurrent pin requests.
    row = db.session.scalar(published_messages(room_id, group_id).where(
        RoomMessage.id == message_id).with_for_update()) if 0 < message_id <= 2147483647 else None
    if row is None:
        raise MessagingError('Message not found.', 404)
    if pinned != (row.pinned_at is not None):
        if pinned and len(db.session.scalars(pinned_query(room_id, group_id).with_for_update()).all()) >= PIN_LIMIT:
            raise MessagingError('This chat already has 3 pins. Unpin a message first.', 409)
        row.pinned_at = utc_now() if pinned else None
        db.session.commit()
        changed(room_id, group_id, notify_workspace=False)
    return {'pins': pin_previews(room, group_id)}


@messaging_bp.get(ROOT)
def history(room_id, group_id):
    room, member, _, _ = require_group(room_id, group_id)
    query = message_query(room_id, group_id).add_columns(history_receipt(room_id, member.user_id))
    before = request.args.get("before")
    if before is not None:
        if len(before) > 10 or not before.isascii() or not before.isdigit() or not 0 < int(before) <= 2147483647:
            raise MessagingError("Invalid history cursor.")
        query = query.where(RoomMessage.id < int(before))
    rows = db.session.execute(query.order_by(RoomMessage.id.desc()).limit(51)).all()
    sources = discussion_sources(room, (row for row, _ in rows[:50]))
    messages = []
    for row, seen in reversed(rows[:50]):
        item = discussion_data(room, row, member.user_id, sources)
        item['seen' if row.sender_id == member.user_id else 'seenByMe'] = bool(seen)
        messages.append(item)
    result = {"messages": messages, "hasMore": len(rows) > 50}
    if before is None:
        result['pins'] = pin_previews(room, group_id)
    return result


@messaging_bp.put(ROOT + "/seen")
def mark_seen(room_id, group_id):
    # Reading an admin-only chat is allowed. Receipts need no room-wide write lock.
    _, member, _, _ = require_group(room_id, group_id, allow_archived=True, lock=False)
    record_views(room_id, group_id, member.user_id, payload().get('messageIds'))
    return {'ok': True}


@messaging_bp.get(ROOT + "/<int:message_id>/seen")
def message_readers(room_id, group_id, message_id):
    _, member, _, _ = require_group(room_id, group_id)
    return {'readers': seen_by(room_id, group_id, member.user_id, message_id)}


def discussion_sources(room, rows):
    # Resolve shared titles for the page and its replies together, including
    # quotes of older messages outside the loaded history.
    sources = []
    for row in rows:
        sources.append(row.work_source)
        quote = row.reply_to
        if (quote and quote.kind == 'share' and not quote.body and quote.room_id == room.id
                and quote.group_id == row.group_id and not quote.deleted_at and quote.review_status == 'published'):
            sources.append(quote.work_source)
    return resolve_sources(room, sources)


def discussion_data(room, row, user_id, sources=None):
    reactions = {}
    for reaction in row.reactions:
        item = reactions.setdefault(reaction.emoji, {'emoji': reaction.emoji, 'count': 0, 'mine': False})
        item['count'] += 1
        item['mine'] |= reaction.user_id == user_id
    if sources is None:
        sources = discussion_sources(room, [row])
    source = sources.get((row.work_source['kind'], row.work_source['id'])) if row.work_source else None
    data = row.to_dict()
    reply = data['replyTo']
    if reply and not reply['deleted'] and row.reply_to.kind == 'share' and not row.reply_to.body:
        ref = row.reply_to.work_source
        shared = sources.get((ref['kind'], ref['id'])) if ref else None
        if shared:
            reply['sourceTitle'] = shared['title']
    return {**data, "source": source, "reactions": list(reactions.values())}


@messaging_bp.get(ROOT + "/<int:message_id>")
def get_message(room_id, group_id, message_id):
    room, member, _, _ = require_group(room_id, group_id)
    row = read_message(room_id, group_id, message_id)
    return discussion_data(room, row, member.user_id)


def read_message(room_id, group_id, message_id):
    row = db.session.scalar(message_query(room_id, group_id).where(RoomMessage.id == message_id)) if 0 < message_id <= 2147483647 else None
    if row is None:
        raise MessagingError("Message not found.", 404)
    return row


@messaging_bp.get(ROOT + "/search")
def search_messages(room_id, group_id):
    room, member, _, _ = require_group(room_id, group_id)
    term = request.args.get('q', '').strip()
    if not 2 <= len(term) <= 100:
        raise MessagingError('Enter between 2 and 100 characters.')
    query = message_query(room_id, group_id).where(RoomMessage.body.icontains(term, autoescape=True))
    rows = db.session.scalars(query.order_by(RoomMessage.id.desc()).limit(25)).all()
    sources = discussion_sources(room, rows)
    return {'messages': [discussion_data(room, row, member.user_id, sources) for row in rows]}


@messaging_bp.patch(ROOT + "/<int:message_id>")
def edit_message(room_id, group_id, message_id):
    room, member, _, _ = require_group(room_id, group_id, writing=True)
    row = read_message(room_id, group_id, message_id)
    if row.sender_id != member.user_id:
        raise MessagingError('Only the sender can edit this message.', 403)
    now = utc_now()
    if row.kind != 'text' or now >= row.created_at + EDIT_WINDOW:
        raise MessagingError('Text messages can be edited for 15 minutes after sending.', 409)
    body = validate_body(payload().get('body'))
    if body != row.body:
        row.body = body
        row.edited_at = now
        row.mentions = [tag for tag in row.mentions or [] if
            re.search(r'(?<!\S)@' + re.escape(tag['name']) + r'(?=$|[\s.,!?;:()\[\]{}])', body, re.IGNORECASE)
            and db.session.get(RoomMember, (room_id, tag['userId']))]
        db.session.commit()
        changed(room_id, group_id)
    return discussion_data(room, row, member.user_id)


@messaging_bp.get(ROOT + "/<int:message_id>/reactions")
def message_reactions(room_id, group_id, message_id):
    _, member, _, _ = require_group(room_id, group_id)
    if not 0 < message_id <= 2147483647:
        raise MessagingError('Message not found.', 404)
    # Fetch the roster only on demand. An empty message still returns one
    # outer-joined row, unlike a deleted or inaccessible message.
    query = (published_messages(room_id, group_id).where(RoomMessage.id == message_id)
             .outerjoin(RoomMessage.reactions).outerjoin(User, User.id == MessageReaction.user_id)
             .with_only_columns(User.id, User.name, User.avatar, MessageReaction.emoji, maintain_column_froms=True)
             .order_by(User.id != member.user_id, User.name, User.id))
    rows = db.session.execute(query).all()
    if not rows:
        raise MessagingError('Message not found.', 404)
    return {'reactions': [{'userId': uid, 'name': name, 'avatar': avatar, 'emoji': emoji}
                          for uid, name, avatar, emoji in rows if uid is not None]}


@messaging_bp.put(ROOT + "/<int:message_id>/reaction")
def react(room_id, group_id, message_id):
    room, member, _, _ = require_group(room_id, group_id, writing=True)
    row = read_message(room_id, group_id, message_id)
    data = payload()
    emoji = data.get('emoji')
    if 'emoji' not in data or (emoji is not None and emoji not in REACTIONS):
        raise MessagingError('Choose a supported reaction.')
    reaction = db.session.get(MessageReaction, (row.id, member.user_id))
    if emoji is None:
        if reaction:
            db.session.delete(reaction)
    elif reaction:
        reaction.emoji = emoji
    else:
        db.session.add(MessageReaction(message_id=row.id, user_id=member.user_id, emoji=emoji))
    db.session.commit()
    changed(room_id, group_id, notify_workspace=False)
    return discussion_data(room, row, member.user_id)


@messaging_bp.post(ROOT + "/<int:message_id>/forward")
def forward_message(room_id, group_id, message_id):
    require_group(room_id, group_id)
    row = read_message(room_id, group_id, message_id)
    if row.kind not in ('text', 'share'):
        raise MessagingError('Choose a text message or shared item to forward.')
    data = payload()
    target = data.get('groupId')
    _, member, _, _ = require_group(room_id, target, writing=True)
    if row.kind == 'share':
        from .sharing import save_share
        room, _, role, _ = require_group(room_id, target, writing=True)
        message = save_share(room, target, member, role, {**data, 'source': row.work_source, 'body': row.body}, forwarded=True)
    else:
        message = save_text(room_id, target, member.user_id, row.body, data.get('clientId'), forwarded=True)
    changed(room_id, target)
    return message, 201


@messaging_bp.patch(ROOT + "/<int:message_id>/discussion")
def update_discussion(room_id, group_id, message_id):
    room, member, role, _ = require_group(room_id, group_id)
    row = read_message(room_id, group_id, message_id)
    if row.sender_id != member.user_id and role not in MODERATORS:
        raise MessagingError("Only the author or a moderator can update this discussion.", 403)
    data = payload()
    for field in ("question", "resolved"):
        if field in data and type(data[field]) is not bool:
            raise MessagingError("Choose a valid discussion status.")
    if "question" in data:
        row.is_question = data["question"]
        if not row.is_question:
            row.resolved_at = None
    if "resolved" in data:
        if not row.is_question:
            raise MessagingError("Mark this discussion as a question first.")
        row.resolved_at = utc_now() if data["resolved"] else None
    if "source" in data:
        if row.kind == 'share':
            raise MessagingError('Shared items keep their original link. Send a new share to link another item.')
        source = validate_source(room, data["source"])
        if source == {"kind": "message", "id": row.id}:
            raise MessagingError("Choose a different room item.")
        row.work_source = source
    db.session.commit()
    changed(room_id, group_id)
    return discussion_data(room, row, member.user_id)


@messaging_bp.post(ROOT)
def send(room_id, group_id):
    room, member, role, group = require_group(room_id, group_id, writing=True)
    data = payload()
    question = data.get("question", False)
    if type(question) is not bool:
        raise MessagingError("Choose a valid discussion type.")
    message = save_text(room_id, group_id, member.user_id, data.get("body"), data.get("clientId"),
                        data.get('replyToId'), data.get('mentionIds'), question=question)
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
    remaining = room.upload_limit_bytes - storage_used(room_id) if room.upload_limit_bytes is not None else None
    message = save_file_message(upload_directory(), request.files.get("file"), room_id, group_id, member.user_id,
                                body, pending=room.require_upload_approval, remaining_bytes=remaining, **context)
    if room.require_upload_approval:
        return {"id": message["id"], "status": "pending"}, 202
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
    if message.sender_id != member.user_id:
        data = payload() if request.is_json else {}
        reason = reason_text(data, "Removed by a room moderator.")
        record_action(room_id, member.user_id, "message.remove", "message", message_id, reason)
    message.deleted_at = utc_now()
    message.pinned_at = None
    db.session.execute(db.update(RoomReport).where(
        RoomReport.message_id == message_id, RoomReport.status == "pending").values(status="removed"))
    db.session.commit()
    discard_file(message.attachment)
    changed(room_id, group_id)
    return {"ok": True}


@messaging_bp.post(ROOT + "/<int:message_id>/reports")
def report_message(room_id, group_id, message_id):
    _, member, _, _ = require_group(room_id, group_id)
    message = db.session.scalar(message_query(room_id, group_id).where(RoomMessage.id == message_id))
    if message is None:
        raise MessagingError("Message not found.", 404)
    if message.sender_id == member.user_id:
        raise MessagingError("You can delete your own messages from the message menu.")
    reason = reason_text(payload())
    report = db.session.scalar(select(RoomReport).where(
        RoomReport.message_id == message_id, RoomReport.reporter_id == member.user_id).with_for_update())
    if report is None:
        db.session.add(RoomReport(room_id=room_id, message_id=message_id, reporter_id=member.user_id, reason=reason))
        db.session.commit()
    return {"ok": True}, 201


@messaging_bp.get(ROOT + "/files/<int:attachment_id>")
def download(room_id, group_id, attachment_id):
    require_group(room_id, group_id)
    attachment = db.session.scalar(select(MessageAttachment).join(RoomMessage).where(
        MessageAttachment.id == attachment_id, RoomMessage.room_id == room_id,
        RoomMessage.group_id == group_id, RoomMessage.deleted_at.is_(None), RoomMessage.review_status == "published"))
    if attachment is None:
        raise MessagingError("Attachment not found.", 404)
    return download_attachment(attachment)

