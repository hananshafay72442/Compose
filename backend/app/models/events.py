from datetime import datetime
from sqlalchemy import DateTime, ForeignKey, Index, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship
from ..extensions import db
from .messaging import utc_now


class RoomEvent(db.Model):
    __tablename__ = 'room_events'
    __table_args__ = (Index('ix_events_room_start', 'room_id', 'starts_at'),)
    id: Mapped[int] = mapped_column(primary_key=True)
    room_id: Mapped[int] = mapped_column(ForeignKey('rooms.id'))
    creator_id: Mapped[int] = mapped_column(ForeignKey('users.id'))
    title: Mapped[str] = mapped_column(String(120))
    description: Mapped[str] = mapped_column(Text, default='')
    location: Mapped[str] = mapped_column(String(300), default='')
    starts_at: Mapped[datetime] = mapped_column(DateTime, index=True)
    duration_minutes: Mapped[int] = mapped_column(default=60)
    version: Mapped[int] = mapped_column(default=1)
    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now)
    room: Mapped['Room'] = relationship()
    creator: Mapped['User'] = relationship()


class EventReminderPreference(db.Model):
    __tablename__ = 'event_reminder_preferences'
    event_id: Mapped[int] = mapped_column(ForeignKey('room_events.id'), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id'), primary_key=True)
    minutes: Mapped[int] = mapped_column()
