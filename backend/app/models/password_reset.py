from datetime import datetime
from sqlalchemy import Boolean, DateTime, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column
from ..extensions import db


class PasswordReset(db.Model):
    __tablename__ = 'password_resets'
    email: Mapped[str] = mapped_column(String(254), primary_key=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'))
    token_hash: Mapped[str | None] = mapped_column(String(64), unique=True)
    session_version: Mapped[int | None]
    requested_at: Mapped[datetime] = mapped_column(DateTime)
    expires_at: Mapped[datetime] = mapped_column(DateTime, index=True)
    queued: Mapped[bool] = mapped_column(Boolean, default=True)
