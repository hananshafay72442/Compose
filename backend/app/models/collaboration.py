from datetime import datetime
from sqlalchemy import BigInteger, Index, LargeBinary, DateTime, ForeignKey, JSON, String, Text, UniqueConstraint
from sqlalchemy.dialects import mysql
from sqlalchemy.orm import Mapped, mapped_column
from ..extensions import db
from .messaging import utc_now

class RoomDocument(db.Model):
    __tablename__ = 'room_documents'
    __table_args__ = (Index('ix_documents_room_updated','room_id','updated_at','id'),)
    id: Mapped[int] = mapped_column(primary_key=True)
    room_id: Mapped[int] = mapped_column(ForeignKey('rooms.id',ondelete='CASCADE'),index=True)
    author_id: Mapped[int | None] = mapped_column(ForeignKey('users.id',ondelete='SET NULL'))
    title: Mapped[str] = mapped_column(String(150))
    topic: Mapped[str] = mapped_column(String(100),default='')
    blocks: Mapped[list] = mapped_column(JSON,default=list)
    y_state: Mapped[bytes | None] = mapped_column(LargeBinary().with_variant(mysql.MEDIUMBLOB(),'mysql'),deferred=True)
    search_text: Mapped[str] = mapped_column(Text,default='',deferred=True)
    revision: Mapped[int] = mapped_column(default=1)
    created_at: Mapped[datetime] = mapped_column(DateTime,default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime,default=utc_now,onupdate=utc_now)

class DocumentCheckpoint(db.Model):
    __tablename__ = 'document_checkpoints'
    id: Mapped[int] = mapped_column(primary_key=True)
    document_id: Mapped[int] = mapped_column(ForeignKey('room_documents.id',ondelete='CASCADE'),index=True)
    author_id: Mapped[int | None] = mapped_column(ForeignKey('users.id',ondelete='SET NULL'))
    name: Mapped[str] = mapped_column(String(100))
    title: Mapped[str] = mapped_column(String(150))
    topic: Mapped[str] = mapped_column(String(100))
    blocks: Mapped[list] = mapped_column(JSON,deferred=True)
    created_at: Mapped[datetime] = mapped_column(DateTime,default=utc_now)

class DocumentComment(db.Model):
    __tablename__ = 'document_comments'
    id: Mapped[int] = mapped_column(primary_key=True)
    document_id: Mapped[int] = mapped_column(ForeignKey('room_documents.id',ondelete='CASCADE'),index=True)
    author_id: Mapped[int | None] = mapped_column(ForeignKey('users.id',ondelete='SET NULL'))
    parent_id: Mapped[int | None] = mapped_column(ForeignKey('document_comments.id',ondelete='CASCADE'))
    block_id: Mapped[str] = mapped_column(String(36))
    quote: Mapped[str] = mapped_column(String(500),default='')
    body: Mapped[str] = mapped_column(Text)
    resolved: Mapped[bool] = mapped_column(default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime,default=utc_now)

class DocumentPresence(db.Model):
    __tablename__ = 'document_presence'
    document_id: Mapped[int] = mapped_column(ForeignKey('room_documents.id',ondelete='CASCADE'),primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id',ondelete='CASCADE'),primary_key=True)
    seen_at: Mapped[datetime] = mapped_column(DateTime,default=utc_now)

class Contribution(db.Model):
    __tablename__ = 'contributions'
    __table_args__ = (UniqueConstraint('room_id','credit_key',name='uq_room_contribution_key'),Index('ix_contributions_room_created','room_id','created_at','id'),Index('ix_contributions_member_kind_date','room_id','user_id','kind','created_at'))
    id: Mapped[int] = mapped_column(primary_key=True)
    room_id: Mapped[int] = mapped_column(ForeignKey('rooms.id',ondelete='CASCADE'),index=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey('users.id',ondelete='SET NULL'))
    credit_key: Mapped[str] = mapped_column(String(150))
    kind: Mapped[str] = mapped_column(String(20))
    source_id: Mapped[int | None] = mapped_column()
    title: Mapped[str] = mapped_column(String(150))
    external_url: Mapped[str | None] = mapped_column(String(300))
    created_at: Mapped[datetime] = mapped_column(DateTime,default=utc_now)

class PulseSettings(db.Model):
    __tablename__ = 'pulse_settings'
    room_id: Mapped[int] = mapped_column(ForeignKey('rooms.id',ondelete='CASCADE'),primary_key=True)
    timezone: Mapped[str] = mapped_column(String(64),default='UTC')
    repository: Mapped[str | None] = mapped_column(String(200))
    webhook_secret: Mapped[str | None] = mapped_column(String(64))
    github_installation_id: Mapped[int | None] = mapped_column(BigInteger)
    github_repository_id: Mapped[int | None] = mapped_column(BigInteger)
    __table_args__ = (Index('ix_pulse_github_app_repo','github_installation_id','github_repository_id'),)
