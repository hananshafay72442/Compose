from datetime import datetime, timezone

from sqlalchemy import DateTime, ForeignKey, Index, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from ..extensions import db


def utc_now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


class RoomMessage(db.Model):
    __tablename__ = "room_messages"
    __table_args__ = (
        Index("ix_room_messages_group_id_id", "group_id", "id"),
        UniqueConstraint("group_id", "sender_id", "client_id", name="uq_room_messages_client_id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    room_id: Mapped[int] = mapped_column(ForeignKey("rooms.id"), index=True)
    group_id: Mapped[int] = mapped_column(ForeignKey("room_groups.id"))
    sender_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    kind: Mapped[str] = mapped_column(String(8))
    body: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now)
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime)
    client_id: Mapped[str | None] = mapped_column(String(36))
    sender: Mapped["User"] = relationship()
    attachment: Mapped["MessageAttachment | None"] = relationship(back_populates="message")

    def to_dict(self):
        return {
            "id": self.id, "roomId": self.room_id, "groupId": self.group_id,
            "senderId": self.sender_id, "senderName": self.sender.name,
            "kind": self.kind, "body": self.body, "clientId": self.client_id,
            "createdAt": self.created_at.isoformat() + "Z",
            "attachment": self.attachment.to_dict() if self.attachment else None,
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
