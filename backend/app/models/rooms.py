from datetime import datetime, timezone

from sqlalchemy import BigInteger, Boolean, DateTime, ForeignKey, String, false
from sqlalchemy.orm import Mapped, mapped_column

from ..extensions import db


class Room(db.Model):
    __tablename__ = "rooms"

    id: Mapped[int] = mapped_column(primary_key=True)
    token: Mapped[str] = mapped_column(String(6), unique=True)
    invite_code: Mapped[str | None] = mapped_column(String(16), unique=True)
    room_name: Mapped[str] = mapped_column(String(60))
    description: Mapped[str] = mapped_column(String(200), default="")
    preset: Mapped[str] = mapped_column(String(16), default="university")
    avatar: Mapped[str | None] = mapped_column(String(24))
    owner_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    messaging_mode: Mapped[str] = mapped_column(String(16), default="all")
    allow_uploads: Mapped[bool] = mapped_column(Boolean, default=True)
    members_can_create_groups: Mapped[bool] = mapped_column(Boolean, default=False)
    allow_joining: Mapped[bool] = mapped_column(Boolean, default=True)
    require_join_approval: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())
    require_upload_approval: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())
    upload_limit_bytes: Mapped[int | None] = mapped_column(BigInteger)
    archived_at: Mapped[datetime | None] = mapped_column(DateTime)
    whiteboard_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    whiteboard_mode: Mapped[str] = mapped_column(String(16), default="all")
    event_creation_mode: Mapped[str] = mapped_column(String(16), default="all")
    video_sharing_mode: Mapped[str] = mapped_column(String(16), default="admins")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )


class RoomMember(db.Model):
    __tablename__ = "room_members"

    room_id: Mapped[int] = mapped_column(ForeignKey("rooms.id"), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), primary_key=True, index=True)
    role: Mapped[str] = mapped_column(String(16), default="member")
    can_message: Mapped[bool] = mapped_column(Boolean, default=True)
    joined_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )


class RoomGroup(db.Model):
    __tablename__ = "room_groups"
    __table_args__ = (db.UniqueConstraint("room_id", "name", name="uq_room_groups_name"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    room_id: Mapped[int] = mapped_column(ForeignKey("rooms.id"), index=True)
    name: Mapped[str] = mapped_column(String(60))
    messaging_mode: Mapped[str] = mapped_column(String(16), default="inherit")
