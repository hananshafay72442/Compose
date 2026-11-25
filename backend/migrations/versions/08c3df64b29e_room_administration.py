"""Add room administration and moderation records."""

import sqlalchemy as sa
from alembic import op

revision = "08c3df64b29e"
down_revision = "93e024c5b7af"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("rooms", sa.Column("require_join_approval", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.add_column("rooms", sa.Column("require_upload_approval", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.add_column("rooms", sa.Column("upload_limit_bytes", sa.BigInteger()))
    op.add_column("rooms", sa.Column("archived_at", sa.DateTime()))
    op.add_column("room_messages", sa.Column("review_status", sa.String(12), nullable=False, server_default="published"))
    op.add_column("room_messages", sa.Column("review_reason", sa.String(500)))

    op.create_table(
        "room_access_requests",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("room_id", sa.Integer(), sa.ForeignKey("rooms.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("status", sa.String(12), nullable=False),
        sa.Column("reason", sa.String(500)),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.UniqueConstraint("room_id", "user_id", name="uq_room_access_request"),
    )
    op.create_table(
        "room_reports",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("room_id", sa.Integer(), sa.ForeignKey("rooms.id", ondelete="CASCADE"), nullable=False),
        sa.Column("message_id", sa.Integer(), sa.ForeignKey("room_messages.id", ondelete="CASCADE"), nullable=False),
        sa.Column("reporter_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL")),
        sa.Column("reason", sa.String(500), nullable=False),
        sa.Column("status", sa.String(12), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.UniqueConstraint("message_id", "reporter_id", name="uq_room_report_message_reporter"),
    )
    op.create_index("ix_room_report_queue", "room_reports", ["room_id", "status", "id"])
    op.create_table(
        "room_audit",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("room_id", sa.Integer(), sa.ForeignKey("rooms.id", ondelete="CASCADE"), nullable=False),
        sa.Column("actor_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL")),
        sa.Column("action", sa.String(40), nullable=False),
        sa.Column("target_type", sa.String(16), nullable=False),
        sa.Column("target_id", sa.Integer(), nullable=False),
        sa.Column("reason", sa.String(500), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
    )
    op.create_index("ix_room_audit_room_id", "room_audit", ["room_id", "id"])


def downgrade():
    # Preserve submissions while keeping unapproved messages hidden in the old schema.
    op.execute("UPDATE room_messages SET deleted_at = created_at "
               "WHERE deleted_at IS NULL AND review_status <> 'published'")
    for table in ("room_audit", "room_reports", "room_access_requests"):
        op.drop_table(table)
    for column in ("review_reason", "review_status"):
        op.drop_column("room_messages", column)
    for column in ("archived_at", "upload_limit_bytes", "require_upload_approval", "require_join_approval"):
        op.drop_column("rooms", column)
