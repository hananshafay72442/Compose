from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, ForeignKeyConstraint, Index, JSON, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from ..extensions import db
from .messaging import utc_now


class RoomPermissionProfiles(db.Model):
    __tablename__ = "room_permission_profiles"
    room_id: Mapped[int] = mapped_column(ForeignKey("rooms.id", ondelete="CASCADE"), primary_key=True)
    profiles: Mapped[dict] = mapped_column(JSON)


class MemberAccess(db.Model):
    __tablename__ = "room_member_access"
    __table_args__ = (
        ForeignKeyConstraint(["room_id", "user_id"], ["room_members.room_id", "room_members.user_id"], ondelete="CASCADE"),
        Index("ix_member_access_expiry", "suspended_until"),
    )
    room_id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(primary_key=True)
    profile: Mapped[str | None] = mapped_column(String(40))
    overrides: Mapped[dict] = mapped_column(JSON, default=dict)
    suspended_until: Mapped[datetime | None] = mapped_column(DateTime)
    suspension_reason: Mapped[str | None] = mapped_column(String(500))


class PermissionRequest(db.Model):
    __tablename__ = "room_permission_requests"
    __table_args__ = (
        ForeignKeyConstraint(["room_id", "user_id"], ["room_members.room_id", "room_members.user_id"], ondelete="CASCADE"),
        UniqueConstraint("room_id", "user_id", "capability", "pending_marker", name="uq_permission_pending"),
        Index("ix_permission_request_queue", "room_id", "status", "id"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    room_id: Mapped[int] = mapped_column()
    user_id: Mapped[int] = mapped_column()
    capability: Mapped[str] = mapped_column(String(40))
    reason: Mapped[str] = mapped_column(String(500), default="")
    status: Mapped[str] = mapped_column(String(16), default="pending")
    pending_marker: Mapped[int | None] = mapped_column(default=1)
    reviewer_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    decision_reason: Mapped[str | None] = mapped_column(String(500))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now)
    decided_at: Mapped[datetime | None] = mapped_column(DateTime)
