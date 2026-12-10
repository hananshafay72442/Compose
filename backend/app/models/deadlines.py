from datetime import date, datetime

from sqlalchemy import Date, DateTime, ForeignKey, Index, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from ..extensions import db
from .messaging import utc_now


class RoomDeadline(db.Model):
    __tablename__ = 'room_deadlines'
    __table_args__ = (Index('ix_deadlines_room_due', 'room_id', 'due_at'), Index('ix_deadline_due_completed','due_at','completed_at'),)

    id: Mapped[int] = mapped_column(primary_key=True)
    room_id: Mapped[int] = mapped_column(ForeignKey('rooms.id', ondelete='CASCADE'))
    creator_id: Mapped[int] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'))
    title: Mapped[str] = mapped_column(String(150))
    description: Mapped[str] = mapped_column(Text, default='')
    due_at: Mapped[datetime] = mapped_column(DateTime)
    due_date: Mapped[date | None] = mapped_column(Date)
    due_timezone: Mapped[str | None] = mapped_column(String(64))
    completed_at: Mapped[datetime | None] = mapped_column(DateTime)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now)


class DeadlineCompletion(db.Model):
    __tablename__ = 'deadline_completions'
    deadline_id: Mapped[int] = mapped_column(ForeignKey('room_deadlines.id', ondelete='CASCADE'), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), primary_key=True, index=True)
    completed_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now)


def completed_for(user_id):
    from sqlalchemy import select, exists, or_
    from ..moellim.models import MoodleActivity, UniversityRoomDeadline
    from ..moellim.sharing import matching_deadline
    local = exists(select(DeadlineCompletion.deadline_id).where(
        DeadlineCompletion.deadline_id == RoomDeadline.id,
        DeadlineCompletion.user_id == user_id)).correlate(RoomDeadline)
    university = exists(select(UniversityRoomDeadline.id).join(MoodleActivity, matching_deadline()).where(
        UniversityRoomDeadline.deadline_id == RoomDeadline.id,
        MoodleActivity.user_id == user_id, MoodleActivity.completed_at.is_not(None))).correlate(RoomDeadline)
    return or_(local, university)


def due_since_join(deadline, member):
    return deadline.due_at >= member.joined_at.replace(tzinfo=None)
