from datetime import date, datetime
from sqlalchemy import Date, ForeignKey, String, Text, UniqueConstraint, select
from sqlalchemy.orm import Mapped, mapped_column
from ..extensions import db
from ..models.messaging import utc_now


class MoodleConnection(db.Model):
    __tablename__ = 'moodle_connections'
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id'), primary_key=True)
    token_ciphertext: Mapped[str] = mapped_column(Text)
    provider: Mapped[str] = mapped_column(String(20), default="moellim", server_default="moellim")
    site_url: Mapped[str | None] = mapped_column(String(500))
    details_json: Mapped[str | None] = mapped_column(Text)
    sync_failures: Mapped[int] = mapped_column(default=0, server_default='0')
    remote_user_id: Mapped[int] = mapped_column()
    remote_username: Mapped[str | None] = mapped_column(String(254))
    display_name: Mapped[str] = mapped_column(String(200))
    enabled: Mapped[bool] = mapped_column(default=True)
    notify: Mapped[bool] = mapped_column(default=True)
    last_sync_at: Mapped[datetime | None] = mapped_column()
    next_sync_at: Mapped[datetime] = mapped_column(default=utc_now, index=True)
    lease_until: Mapped[datetime | None] = mapped_column()
    error: Mapped[str | None] = mapped_column(String(500))


class MoodleActivity(db.Model):
    __tablename__ = 'moodle_activities'
    __table_args__ = (UniqueConstraint('user_id', 'source_key', name='uq_moodle_activity'),)
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id'), index=True)
    source_key: Mapped[str] = mapped_column(String(100))
    origin_key: Mapped[str | None] = mapped_column(String(64), index=True)
    link_key: Mapped[str | None] = mapped_column(String(64), index=True)
    kind: Mapped[str] = mapped_column(String(30))
    title: Mapped[str] = mapped_column(String(250))
    course: Mapped[str] = mapped_column(String(250))
    description: Mapped[str] = mapped_column(Text)
    url: Mapped[str] = mapped_column(String(1000))
    due_at: Mapped[datetime | None] = mapped_column()
    due_date: Mapped[date | None] = mapped_column(Date)
    created_at: Mapped[datetime] = mapped_column(default=utc_now)
    notified: Mapped[bool] = mapped_column(default=False)
    read_at: Mapped[datetime | None] = mapped_column()
    dismissed_at: Mapped[datetime | None] = mapped_column()
    completed_at: Mapped[datetime | None] = mapped_column()
    submitted_at: Mapped[datetime | None] = mapped_column()


class MoodlePush(db.Model):
    __tablename__ = 'moodle_push_deliveries'
    __table_args__ = (UniqueConstraint('activity_id', 'subscription_id', 'event_key', name='uq_moodle_push_event'),)
    id: Mapped[int] = mapped_column(primary_key=True)
    activity_id: Mapped[int] = mapped_column(ForeignKey('moodle_activities.id', ondelete='CASCADE'))
    subscription_id: Mapped[int] = mapped_column(ForeignKey('push_subscriptions.id', ondelete='CASCADE'))
    event_key: Mapped[str] = mapped_column(String(150), default='activity', server_default='activity')
    attempts: Mapped[int] = mapped_column(default=0)
    available_at: Mapped[datetime] = mapped_column(default=utc_now, index=True)
    sent_at: Mapped[datetime | None] = mapped_column()


class UniversityRoomLink(db.Model):
    __tablename__ = 'university_room_links'
    __table_args__ = (UniqueConstraint('room_id', 'user_id', 'course', name='uq_university_room_course'),)
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id'), index=True)
    room_id: Mapped[int] = mapped_column(ForeignKey('rooms.id', ondelete='CASCADE'))
    course: Mapped[str] = mapped_column(String(250))
    announce_uploads: Mapped[bool] = mapped_column(default=False, server_default='0')


class UniversityRoomDeadline(db.Model):
    __tablename__ = 'university_room_deadlines'
    __table_args__ = (UniqueConstraint('room_id', 'source_key', name='uq_university_room_deadline'),)
    id: Mapped[int] = mapped_column(primary_key=True)
    room_id: Mapped[int] = mapped_column(ForeignKey('rooms.id', ondelete='CASCADE'))
    source_key: Mapped[str] = mapped_column(String(100))
    link_key: Mapped[str | None] = mapped_column(String(64), index=True)
    deadline_id: Mapped[int] = mapped_column(ForeignKey('room_deadlines.id', ondelete='CASCADE'))


def existing_activities(user_id, source_keys):
    rows = {}
    for start in range(0, len(source_keys), 500):
        batch = db.session.scalars(select(MoodleActivity).where(
            MoodleActivity.user_id == user_id,
            MoodleActivity.source_key.in_(source_keys[start:start + 500])))
        rows.update((row.source_key, row) for row in batch)
    return rows
