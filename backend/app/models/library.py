from datetime import datetime
from sqlalchemy import DateTime, ForeignKey, String, Text, JSON, LargeBinary, UniqueConstraint
from sqlalchemy.dialects import mysql
from sqlalchemy.orm import Mapped, mapped_column
from ..extensions import db
from .messaging import utc_now

class ResourceFolder(db.Model):
    __tablename__ = 'resource_folders'
    __table_args__ = (UniqueConstraint('room_id','parent_id','name',name='uq_resource_folder_sibling'),)
    id: Mapped[int] = mapped_column(primary_key=True)
    room_id: Mapped[int] = mapped_column(ForeignKey('rooms.id',ondelete='CASCADE'),index=True)
    parent_id: Mapped[int | None] = mapped_column(ForeignKey('resource_folders.id', ondelete='CASCADE'), index=True)
    name: Mapped[str] = mapped_column(String(100))
    description: Mapped[str] = mapped_column(Text,default='')

class Resource(db.Model):
    __tablename__ = 'room_resources'
    id: Mapped[int] = mapped_column(primary_key=True)
    room_id: Mapped[int] = mapped_column(ForeignKey('rooms.id',ondelete='CASCADE'),index=True)
    author_id: Mapped[int | None] = mapped_column(ForeignKey('users.id',ondelete='SET NULL'))
    folder_id: Mapped[int | None] = mapped_column(ForeignKey('resource_folders.id',ondelete='SET NULL'))
    title: Mapped[str] = mapped_column(String(150))
    description: Mapped[str] = mapped_column(Text,default='')
    kind: Mapped[str] = mapped_column(String(12))
    content: Mapped[str] = mapped_column(Text,default='')
    tags: Mapped[list] = mapped_column(JSON,default=list)
    version: Mapped[str] = mapped_column(String(40),default='1')
    pinned: Mapped[bool] = mapped_column(default=False)
    status: Mapped[str] = mapped_column(String(12),default='published')
    reason: Mapped[str | None] = mapped_column(String(500))
    source: Mapped[dict | None] = mapped_column(JSON)
    file_name: Mapped[str | None] = mapped_column(String(255))
    mime_type: Mapped[str | None] = mapped_column(String(127))
    size_bytes: Mapped[int] = mapped_column(default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime,default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime,default=utc_now,onupdate=utc_now)

class ResourceChunk(db.Model):
    __tablename__ = 'resource_chunks'
    resource_id: Mapped[int] = mapped_column(ForeignKey('room_resources.id',ondelete='CASCADE'),primary_key=True)
    number: Mapped[int] = mapped_column(primary_key=True)
    data: Mapped[bytes] = mapped_column(LargeBinary().with_variant(mysql.MEDIUMBLOB(),'mysql'))

class ResourceBookmark(db.Model):
    __tablename__ = 'resource_bookmarks'
    resource_id: Mapped[int] = mapped_column(ForeignKey('room_resources.id',ondelete='CASCADE'),primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id',ondelete='CASCADE'),primary_key=True)
