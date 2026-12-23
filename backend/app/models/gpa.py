from sqlalchemy import ForeignKey, ForeignKeyConstraint, JSON
from sqlalchemy.orm import Mapped, mapped_column

from ..extensions import db


class RoomGpa(db.Model):
    __tablename__ = 'room_gpa'
    room_id: Mapped[int] = mapped_column(ForeignKey('rooms.id', ondelete='CASCADE'), primary_key=True)
    version: Mapped[int] = mapped_column()
    current_semester: Mapped[int] = mapped_column(default=1, server_default='1')
    rules: Mapped[dict] = mapped_column(JSON)
    courses: Mapped[list] = mapped_column(JSON)


class MemberGpa(db.Model):
    __tablename__ = 'member_gpa'
    __table_args__ = (
        ForeignKeyConstraint(['room_id', 'user_id'], ['room_members.room_id', 'room_members.user_id'],
                             ondelete='CASCADE'),
    )
    room_id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(primary_key=True)
    version: Mapped[int] = mapped_column()
    courses: Mapped[list] = mapped_column(JSON)
    hidden: Mapped[list] = mapped_column(JSON)
    current_semester: Mapped[int | None] = mapped_column()
