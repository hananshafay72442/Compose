from datetime import date, datetime

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, JSON, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from ..extensions import db
from .messaging import utc_now as utcnow

NOTE_KINDS = ("note", "question")
TASK_STATUSES = ("todo", "in_progress", "completed")
TASK_PRIORITIES = ("low", "medium", "high")


class Recording(db.Model):
    __tablename__ = "vw_recordings"
    __table_args__ = (UniqueConstraint("room_id", "external_id", "version", name="uq_vw_room_video_version"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    room_id: Mapped[int] = mapped_column(ForeignKey("rooms.id"), index=True)
    shared_by: Mapped[int] = mapped_column(ForeignKey("users.id"))
    external_id: Mapped[str] = mapped_column(String(128))
    source_url: Mapped[str | None] = mapped_column(String(1000))
    title: Mapped[str | None] = mapped_column(String(255))
    version: Mapped[int] = mapped_column(default=1)
    duration_seconds: Mapped[int | None] = mapped_column()
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow)
    notes: Mapped[list["Note"]] = relationship(back_populates="recording", cascade="all, delete-orphan")


class Note(db.Model):
    __tablename__ = "vw_notes"

    id: Mapped[int] = mapped_column(primary_key=True)
    recording_id: Mapped[int] = mapped_column(ForeignKey("vw_recordings.id", ondelete="CASCADE"), index=True)
    parent_id: Mapped[int | None] = mapped_column(ForeignKey("vw_notes.id", ondelete="CASCADE"), index=True)
    author_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    author_name: Mapped[str] = mapped_column(String(80))
    title: Mapped[str | None] = mapped_column(String(200))
    content: Mapped[str] = mapped_column(Text)
    kind: Mapped[str] = mapped_column(String(16), default="note")
    timestamp_seconds: Mapped[int] = mapped_column(default=0, index=True)
    mentions: Mapped[list] = mapped_column(JSON, default=list)
    resolved: Mapped[bool] = mapped_column(Boolean, default=False)
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime)
    resolved_by: Mapped[str | None] = mapped_column(String(80))
    document_id: Mapped[str | None] = mapped_column(String(128))
    document_label: Mapped[str | None] = mapped_column(String(255))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow)
    recording: Mapped["Recording"] = relationship(back_populates="notes")
    parent: Mapped["Note | None"] = relationship(remote_side=[id], back_populates="replies")
    replies: Mapped[list["Note"]] = relationship(back_populates="parent", cascade="all, delete-orphan", order_by="Note.timestamp_seconds, Note.id")
    tasks: Mapped[list["Task"]] = relationship(back_populates="source_note", cascade="all, delete-orphan", order_by="Task.id")


class Task(db.Model):
    __tablename__ = "vw_tasks"

    id: Mapped[int] = mapped_column(primary_key=True)
    source_note_id: Mapped[int] = mapped_column(ForeignKey("vw_notes.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(255))
    description: Mapped[str | None] = mapped_column(Text)
    assignee: Mapped[str | None] = mapped_column(String(80))
    status: Mapped[str] = mapped_column(String(24), default="todo")
    priority: Mapped[str] = mapped_column(String(16), default="medium")
    due_date: Mapped[date | None] = mapped_column(Date)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime)
    source_note: Mapped["Note"] = relationship(back_populates="tasks")
