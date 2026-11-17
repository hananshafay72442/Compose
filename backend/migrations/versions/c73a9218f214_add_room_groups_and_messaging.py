"""Add room groups, member permissions, messages and private attachments."""
from alembic import op
import sqlalchemy as sa

revision = "c73a9218f214"
down_revision = "b42d8910a731"
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table("rooms") as batch:
        batch.add_column(sa.Column("messaging_mode", sa.String(16), nullable=False, server_default="all"))
        batch.add_column(sa.Column("allow_uploads", sa.Boolean(), nullable=False, server_default=sa.true()))
        batch.add_column(sa.Column("members_can_create_groups", sa.Boolean(), nullable=False, server_default=sa.false()))
        batch.add_column(sa.Column("allow_joining", sa.Boolean(), nullable=False, server_default=sa.true()))
    with op.batch_alter_table("room_members") as batch:
        batch.add_column(sa.Column("role", sa.String(16), nullable=False, server_default="member"))
        batch.add_column(sa.Column("can_message", sa.Boolean(), nullable=False, server_default=sa.true()))
    groups = op.create_table("room_groups",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("room_id", sa.Integer(), sa.ForeignKey("rooms.id"), nullable=False),
        sa.Column("name", sa.String(60), nullable=False),
        sa.Column("messaging_mode", sa.String(16), nullable=False),
        sa.UniqueConstraint("room_id", "name", name="uq_room_groups_name"))
    op.create_index("ix_room_groups_room_id", "room_groups", ["room_id"])
    rooms = sa.table("rooms", sa.column("id", sa.Integer()))
    op.get_bind().execute(groups.insert().from_select(
        ["room_id", "name", "messaging_mode"],
        sa.select(rooms.c.id, sa.literal("General"), sa.literal("inherit"))))
    op.create_table("room_messages",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("room_id", sa.Integer(), sa.ForeignKey("rooms.id"), nullable=False),
        sa.Column("group_id", sa.Integer(), sa.ForeignKey("room_groups.id"), nullable=False),
        sa.Column("sender_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("kind", sa.String(8), nullable=False),
        sa.Column("body", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("deleted_at", sa.DateTime(), nullable=True),
        sa.Column("client_id", sa.String(36), nullable=True),
        sa.UniqueConstraint("group_id", "sender_id", "client_id", name="uq_room_messages_client_id"))
    op.create_index("ix_room_messages_room_id", "room_messages", ["room_id"])
    op.create_index("ix_room_messages_group_id_id", "room_messages", ["group_id", "id"])
    op.create_table("message_attachments",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("message_id", sa.Integer(), sa.ForeignKey("room_messages.id"), nullable=False, unique=True),
        sa.Column("original_name", sa.String(255), nullable=False),
        sa.Column("stored_name", sa.String(64), nullable=False, unique=True),
        sa.Column("mime_type", sa.String(127), nullable=False),
        sa.Column("size_bytes", sa.Integer(), nullable=False))


def downgrade():
    op.drop_table("message_attachments")
    op.drop_table("room_messages")
    op.drop_table("room_groups")
    with op.batch_alter_table("room_members") as batch:
        batch.drop_column("can_message")
        batch.drop_column("role")
    with op.batch_alter_table("rooms") as batch:
        for column in ("allow_joining", "members_can_create_groups", "allow_uploads", "messaging_mode"):
            batch.drop_column(column)
