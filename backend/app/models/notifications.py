from datetime import datetime
from sqlalchemy import Boolean, DateTime, ForeignKey, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship
from ..extensions import db
from .messaging import utc_now


DEFAULT_DEADLINE_REMINDER_MINUTES = 1440


class UserSettings(db.Model):
    __tablename__ = 'user_settings'
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id'), primary_key=True)
    notifications_enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    reminder_minutes: Mapped[int] = mapped_column(default=30)
    deadline_reminder_minutes: Mapped[int] = mapped_column(
        default=DEFAULT_DEADLINE_REMINDER_MINUTES, server_default=str(DEFAULT_DEADLINE_REMINDER_MINUTES))
    timezone: Mapped[str] = mapped_column(String(64), default='UTC')
    push_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    workspace_tour_seen: Mapped[bool] = mapped_column(Boolean, default=True, server_default='1')
    room_tour_seen: Mapped[bool] = mapped_column(Boolean, default=True, server_default='1')
    deadline_fifteen_enabled: Mapped[bool] = mapped_column(Boolean, default=True, server_default='1')
    deadline_due_enabled: Mapped[bool] = mapped_column(Boolean, default=True, server_default='1')


class EventNotification(db.Model):
    __tablename__ = 'event_notifications'
    __table_args__ = (UniqueConstraint('event_id', 'user_id', 'event_version', 'kind', name='uq_event_notification'),)
    id: Mapped[int] = mapped_column(primary_key=True)
    event_id: Mapped[int] = mapped_column(ForeignKey('room_events.id'))
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id'), index=True)
    event_version: Mapped[int] = mapped_column()
    kind: Mapped[str] = mapped_column(String(12))
    read_at: Mapped[datetime | None] = mapped_column(DateTime)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now)
    dismissed_at: Mapped[datetime | None] = mapped_column(DateTime)
    event: Mapped['RoomEvent'] = relationship()


class PushSubscription(db.Model):
    __tablename__ = 'push_subscriptions'
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id'), index=True)
    endpoint_hash: Mapped[str] = mapped_column(String(64), unique=True)
    endpoint: Mapped[str] = mapped_column(Text)
    p256dh: Mapped[str] = mapped_column(String(128))
    auth: Mapped[str] = mapped_column(String(64))
    last_test_at: Mapped[datetime | None] = mapped_column(DateTime)


class PushDelivery(db.Model):
    __tablename__ = 'push_deliveries'
    __table_args__ = (UniqueConstraint('notification_id', 'subscription_id', name='uq_push_delivery'),)
    id: Mapped[int] = mapped_column(primary_key=True)
    notification_id: Mapped[int] = mapped_column(ForeignKey('event_notifications.id'), index=True)
    subscription_id: Mapped[int] = mapped_column(ForeignKey('push_subscriptions.id', ondelete='CASCADE'))
    attempts: Mapped[int] = mapped_column(default=0)
    available_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now, index=True)
    sent_at: Mapped[datetime | None] = mapped_column(DateTime)
    notification: Mapped['EventNotification'] = relationship()
    subscription: Mapped['PushSubscription'] = relationship()

class RoomPushDelivery(db.Model):
    __tablename__ = 'room_push_deliveries'
    __table_args__ = (UniqueConstraint('alert_id','subscription_id',name='uq_room_push_delivery'),)
    id: Mapped[int] = mapped_column(primary_key=True)
    alert_id: Mapped[int] = mapped_column(ForeignKey('room_alerts.id',ondelete='CASCADE'),index=True)
    subscription_id: Mapped[int] = mapped_column(ForeignKey('push_subscriptions.id',ondelete='CASCADE'),index=True)
    attempts: Mapped[int] = mapped_column(default=0)
    available_at: Mapped[datetime] = mapped_column(DateTime,default=utc_now,index=True)
    sent_at: Mapped[datetime | None] = mapped_column(DateTime)
