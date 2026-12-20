from datetime import datetime

from sqlalchemy import ForeignKeyConstraint, String
from sqlalchemy.orm import Mapped, mapped_column

from ..extensions import db


class CalendarSubscription(db.Model):
    __tablename__ = 'calendar_subscriptions'
    __table_args__ = (
        ForeignKeyConstraint(['room_id', 'user_id'],
                             ['room_members.room_id', 'room_members.user_id'],
                             ondelete='CASCADE', name='fk_calendar_subscription_member'),
    )
    room_id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(primary_key=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)



class PersonalCalendarSubscription(db.Model):
    __tablename__ = 'personal_calendar_subscriptions'
    user_id: Mapped[int] = mapped_column(db.ForeignKey('users.id', ondelete='CASCADE'), primary_key=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    google_fetched_at: Mapped[datetime | None] = mapped_column()
    google_feed_digest: Mapped[str | None] = mapped_column(String(64))
