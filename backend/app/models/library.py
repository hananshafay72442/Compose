import re
from datetime import datetime
from sqlalchemy import Index, DateTime, ForeignKey, String, Text, JSON, LargeBinary, UniqueConstraint
from sqlalchemy.dialects import mysql
from sqlalchemy.orm import Mapped, mapped_column, validates
from ..extensions import db
from .messaging import utc_now


def library_name_key(title):
    """Compare each number by significant digit count, then by its digits."""
    def number(match):
        digits = str(int(match[0]))
        # Titles are limited to 150 characters, so three places cover every run.
        return f'{len(digits):03d}{digits}'

    return re.sub(r'\d+', number, title.casefold())


class ResourceFolder(db.Model):
    __tablename__ = 'resource_folders'
    __table_args__ = (UniqueConstraint('room_id','parent_id','name',name='uq_resource_folder_sibling'),)
    id: Mapped[int] = mapped_column(primary_key=True)
    room_id: Mapped[int] = mapped_column(ForeignKey('rooms.id',ondelete='CASCADE'),index=True)
    parent_id: Mapped[int | None] = mapped_column(ForeignKey('resource_folders.id', ondelete='CASCADE'), index=True)
    creator_id: Mapped[int | None] = mapped_column(ForeignKey('users.id', ondelete='SET NULL'))
    name: Mapped[str] = mapped_column(String(100))
    description: Mapped[str] = mapped_column(Text,default='')

class ResourceFile(db.Model):
    __tablename__ = 'resource_files'
    id: Mapped[int] = mapped_column(primary_key=True)
    room_id: Mapped[int] = mapped_column(ForeignKey('rooms.id', ondelete='CASCADE'), index=True)
    size_bytes: Mapped[int] = mapped_column(default=0)
    edited_by_id: Mapped[int | None] = mapped_column(ForeignKey('users.id', ondelete='SET NULL', name='fk_resource_files_editor'))
    edited_at: Mapped[datetime | None] = mapped_column(DateTime)
    code_changes: Mapped[list | None] = mapped_column(JSON)

class LibraryOperation(db.Model):
    __tablename__ = 'library_operations'
    __table_args__ = (UniqueConstraint('room_id', 'user_id', 'request_id', name='uq_library_operation_request'),)
    id: Mapped[int] = mapped_column(primary_key=True)
    room_id: Mapped[int] = mapped_column(ForeignKey('rooms.id', ondelete='CASCADE'))
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'))
    request_id: Mapped[str] = mapped_column(String(36))
    signature: Mapped[str] = mapped_column(String(64))
    result: Mapped[dict] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now)

class Resource(db.Model):
    __tablename__ = 'room_resources'
    __table_args__ = (Index('ix_resources_room_folder_status','room_id','folder_id','status','pinned','id'),)
    id: Mapped[int] = mapped_column(primary_key=True)
    room_id: Mapped[int] = mapped_column(ForeignKey('rooms.id',ondelete='CASCADE'),index=True)
    author_id: Mapped[int | None] = mapped_column(ForeignKey('users.id',ondelete='SET NULL'))
    folder_id: Mapped[int | None] = mapped_column(ForeignKey('resource_folders.id',ondelete='SET NULL'))
    title: Mapped[str] = mapped_column(String(150))
    title_key: Mapped[str] = mapped_column(String(600), server_default='')
    description: Mapped[str] = mapped_column(Text,default='')
    kind: Mapped[str] = mapped_column(String(12))
    content: Mapped[str] = mapped_column(Text,default='')
    tags: Mapped[list] = mapped_column(JSON,default=list)
    version: Mapped[str] = mapped_column(String(40),default='1')
    pinned: Mapped[bool] = mapped_column(default=False)
    status: Mapped[str] = mapped_column(String(12),default='published')
    reason: Mapped[str | None] = mapped_column(String(500))
    source: Mapped[dict | None] = mapped_column(JSON)
    file_id: Mapped[int | None] = mapped_column(ForeignKey('resource_files.id', ondelete='SET NULL'), index=True)
    file_name: Mapped[str | None] = mapped_column(String(255))
    mime_type: Mapped[str | None] = mapped_column(String(127))
    size_bytes: Mapped[int] = mapped_column(default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime,default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime,default=utc_now,onupdate=utc_now)

    @validates('title')
    def set_title_key(self, _key, title):
        self.title_key = library_name_key(title)
        return title

class ResourceChunk(db.Model):
    __tablename__ = 'resource_chunks'
    file_id: Mapped[int] = mapped_column(ForeignKey('resource_files.id',ondelete='CASCADE'),primary_key=True)
    number: Mapped[int] = mapped_column(primary_key=True)
    data: Mapped[bytes] = mapped_column(LargeBinary().with_variant(mysql.MEDIUMBLOB(),'mysql'))

class ResourceBookmark(db.Model):
    __tablename__ = 'resource_bookmarks'
    resource_id: Mapped[int] = mapped_column(ForeignKey('room_resources.id',ondelete='CASCADE'),primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id',ondelete='CASCADE'),primary_key=True)
