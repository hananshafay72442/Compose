from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, JSON, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from ..extensions import db
from .messaging import utc_now


class BoardElement(db.Model):
    __tablename__ = "board_elements"
    __table_args__ = (UniqueConstraint("room_id", "action_key", name="uq_board_room_action"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    room_id: Mapped[int] = mapped_column(ForeignKey("rooms.id"), index=True)
    author_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    action_key: Mapped[str] = mapped_column(String(36))
    element: Mapped[dict] = mapped_column(JSON)
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now)

    def to_dict(self):
        return {**self.element, "id": self.id, "active": self.active}
