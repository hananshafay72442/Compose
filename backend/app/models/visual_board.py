from sqlalchemy import ForeignKey, Index, JSON, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from ..extensions import db


class VisualPin(db.Model):
    __tablename__ = 'visual_pins'
    __table_args__ = (Index('ix_visual_pins_room', 'room_id'),)

    id: Mapped[int] = mapped_column(primary_key=True)
    room_id: Mapped[int] = mapped_column(ForeignKey('rooms.id', ondelete='CASCADE'))
    creator_id: Mapped[int | None] = mapped_column(ForeignKey('users.id', ondelete='SET NULL'))
    kind: Mapped[str] = mapped_column(String(16))
    lane: Mapped[str] = mapped_column(String(16))
    color: Mapped[str] = mapped_column(String(16))
    position: Mapped[int] = mapped_column()
    canvas_x: Mapped[int | None] = mapped_column()
    canvas_y: Mapped[int | None] = mapped_column()
    group_name: Mapped[str | None] = mapped_column(String(60))
    subheading: Mapped[str | None] = mapped_column(String(60))
    source_id: Mapped[int | None] = mapped_column()
    content: Mapped[dict] = mapped_column(JSON)
    creator: Mapped['User | None'] = relationship()


class VisualComment(db.Model):
    __tablename__ = 'visual_comments'
    __table_args__ = (Index('ix_visual_comments_pin', 'pin_id'),)

    id: Mapped[int] = mapped_column(primary_key=True)
    pin_id: Mapped[int] = mapped_column(ForeignKey('visual_pins.id', ondelete='CASCADE'))
    author_id: Mapped[int | None] = mapped_column(ForeignKey('users.id', ondelete='SET NULL'))
    body: Mapped[str] = mapped_column(Text)
    mentions: Mapped[list] = mapped_column(JSON)
    author: Mapped['User | None'] = relationship()


class VisualThread(db.Model):
    __tablename__ = 'visual_threads'
    __table_args__ = (UniqueConstraint('room_id', 'pin_a_id', 'pin_b_id', name='uq_visual_threads_pair'),)

    id: Mapped[int] = mapped_column(primary_key=True)
    label: Mapped[str | None] = mapped_column(String(60))
    room_id: Mapped[int] = mapped_column(ForeignKey('rooms.id', ondelete='CASCADE'))
    pin_a_id: Mapped[int] = mapped_column(ForeignKey('visual_pins.id', ondelete='CASCADE'))
    pin_b_id: Mapped[int] = mapped_column(ForeignKey('visual_pins.id', ondelete='CASCADE'))
    creator_id: Mapped[int | None] = mapped_column(ForeignKey('users.id', ondelete='SET NULL'))
