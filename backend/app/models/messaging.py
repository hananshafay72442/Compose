from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, ForeignKey, Index, JSON, String, Text, UniqueConstraint, false, LargeBinary
from sqlalchemy.dialects import mysql
from sqlalchemy.orm import Mapped, mapped_column, relationship

from ..extensions import db


def utc_now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


class RoomMessage(db.Model):
    __tablename__ = "room_messages"
    __table_args__ = (
        Index("ix_room_messages_group_id_id", "group_id", "id"),
        Index("ix_room_messages_group_pin", "group_id", "pinned_at"),
        Index("ix_messages_room_review_group","room_id","review_status","deleted_at","group_id","id"),
        UniqueConstraint("group_id", "sender_id", "client_id", name="uq_room_messages_client_id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    room_id: Mapped[int] = mapped_column(ForeignKey("rooms.id"), index=True)
    group_id: Mapped[int] = mapped_column(ForeignKey("room_groups.id"))
    sender_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    kind: Mapped[str] = mapped_column(String(8))
    body: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now)
    forwarded: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())
    edited_at: Mapped[datetime | None] = mapped_column(DateTime)
    pinned_at: Mapped[datetime | None] = mapped_column(DateTime)
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime)
    review_status: Mapped[str] = mapped_column(String(12), default="published", server_default="published")
    review_reason: Mapped[str | None] = mapped_column(String(500))
    is_question: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime)
    work_source: Mapped[dict | None] = mapped_column(JSON)
    client_id: Mapped[str | None] = mapped_column(String(36))
    reply_to_id: Mapped[int | None] = mapped_column(ForeignKey('room_messages.id', ondelete='SET NULL'), index=True)
    mentions: Mapped[list[dict] | None] = mapped_column(JSON, default=list)
    sender: Mapped["User"] = relationship()
    attachment: Mapped["MessageAttachment | None"] = relationship(back_populates="message")
    reply_to: Mapped["RoomMessage | None"] = relationship(remote_side=[id], foreign_keys=[reply_to_id])

    reactions: Mapped[list["MessageReaction"]] = relationship()

    def to_dict(self):
        quote = self.reply_to
        reply = None
        if quote and quote.room_id == self.room_id and quote.group_id == self.group_id:
            deleted = quote.deleted_at is not None or quote.review_status != "published"
            reply = {'id': quote.id, 'senderId': quote.sender_id, 'senderName': quote.sender.name, 'deleted': deleted,
                     'body': None if deleted else (quote.body or ('Shared item' if quote.kind == 'share' else ''))[:240],
                     'attachmentName': quote.attachment.original_name if not deleted and quote.attachment else None}
        return {
            "id": self.id, "roomId": self.room_id, "groupId": self.group_id,
            "senderId": self.sender_id, "senderName": self.sender.name, "senderAvatar": self.sender.avatar,
            "kind": self.kind, "body": self.body, "clientId": self.client_id,
            "createdAt": self.created_at.isoformat() + "Z",
            "forwarded": self.forwarded,
            "editedAt": self.edited_at.isoformat() + "Z" if self.edited_at else None,
            "attachment": self.attachment.to_dict() if self.attachment else None,
            'replyTo': reply, 'mentions': self.mentions or [],
            "question": self.is_question, "resolved": self.resolved_at is not None,
            "source": self.work_source,
        }


class MessageAttachment(db.Model):
    __tablename__ = "message_attachments"

    id: Mapped[int] = mapped_column(primary_key=True)
    message_id: Mapped[int] = mapped_column(ForeignKey("room_messages.id"), unique=True)
    original_name: Mapped[str] = mapped_column(String(255))
    stored_name: Mapped[str] = mapped_column(String(64), unique=True)
    mime_type: Mapped[str] = mapped_column(String(127))
    size_bytes: Mapped[int] = mapped_column()
    message: Mapped["RoomMessage"] = relationship(back_populates="attachment")

    def to_dict(self):
        return {"id": self.id, "name": self.original_name,
                "size": self.size_bytes, "mimeType": self.mime_type}



class MessageAttachmentChunk(db.Model):
    __tablename__ = 'message_attachment_chunks'
    attachment_id: Mapped[int] = mapped_column(ForeignKey('message_attachments.id', ondelete='CASCADE'), primary_key=True)
    number: Mapped[int] = mapped_column(primary_key=True)
    data: Mapped[bytes] = mapped_column(LargeBinary().with_variant(mysql.MEDIUMBLOB(), 'mysql'))


class MessageReceipt(db.Model):
    __tablename__ = 'message_receipts'

    message_id: Mapped[int] = mapped_column(ForeignKey('room_messages.id', ondelete='CASCADE'), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), primary_key=True)
    seen_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now)


class MessageReaction(db.Model):
    __tablename__ = 'message_reactions'

    message_id: Mapped[int] = mapped_column(ForeignKey('room_messages.id', ondelete='CASCADE'), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), primary_key=True)
    emoji: Mapped[str] = mapped_column(String(16))


class ScheduledMessage(db.Model):
    __tablename__ = 'scheduled_messages'
    __table_args__ = (
        UniqueConstraint('group_id', 'sender_id', 'client_id', name='uq_scheduled_message_client'),
        Index('ix_scheduled_messages_due', 'failure', 'send_at'),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    group_id: Mapped[int] = mapped_column(ForeignKey('room_groups.id', ondelete='CASCADE'))
    sender_id: Mapped[int] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), index=True)
    client_id: Mapped[str] = mapped_column(String(36))
    body: Mapped[str] = mapped_column(Text)
    reply_to_id: Mapped[int | None] = mapped_column()
    mention_ids: Mapped[list[int]] = mapped_column(JSON)
    send_at: Mapped[datetime] = mapped_column(DateTime)
    failure: Mapped[str | None] = mapped_column(String(300))
