from datetime import datetime, timezone

from sqlalchemy import DateTime, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from ..extensions import db

class Announcements(db.Model):
    __tablename__ = 'Announcements'

    id: Mapped[int] = mapped_column(primary_key=True)

    title: Mapped[str] = mapped_column(String(150))
    announcement: Mapped[str] = mapped_column(Text)

    room_id: Mapped[int] = mapped_column()
    creator_id: Mapped[int] = mapped_column()
    pinned_at: Mapped[datetime | None] = mapped_column(DateTime)

    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=lambda: datetime.now(timezone.utc).replace(tzinfo=None),
    )
