from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column

from ..extensions import db


class RoomMeeting(db.Model):
    __tablename__ = "room_meetings"

    room_id: Mapped[int] = mapped_column(ForeignKey("rooms.id", ondelete="CASCADE"), primary_key=True)
    code: Mapped[str] = mapped_column(String(32), unique=True)
    # The host can leave the room or delete their account without blocking room operations.
    host_id: Mapped[int]
    expires_at: Mapped[datetime] = mapped_column(DateTime)
