"""Add account identities, task tracking and room collaboration metadata."""

import sqlalchemy as sa
from alembic import op

revision = "2e51b38d4a90"
down_revision = "08c3df64b29e"
branch_labels = None
depends_on = None


def foreign_id(name, table, *, nullable=False, primary_key=False):
    return sa.Column(name, sa.Integer(), sa.ForeignKey(
        table + ".id", ondelete="SET NULL" if nullable else "CASCADE"),
        nullable=nullable, primary_key=primary_key)


def upgrade():
    with op.batch_alter_table("rooms") as batch:
        batch.add_column(sa.Column("invite_code", sa.String(16)))
        batch.create_unique_constraint("uq_rooms_invite_code", ["invite_code"])
    with op.batch_alter_table("users") as batch:
        batch.add_column(sa.Column("github_id", sa.BigInteger()))
        batch.add_column(sa.Column("github_login", sa.String(39)))
        batch.add_column(sa.Column("session_version", sa.Integer(), server_default="0", nullable=False))
        batch.create_unique_constraint("uq_users_github_id", ["github_id"])
    op.add_column("room_messages", sa.Column("is_question", sa.Boolean(), server_default=sa.false(), nullable=False))
    op.add_column("room_messages", sa.Column("resolved_at", sa.DateTime()))
    op.add_column("room_messages", sa.Column("work_source", sa.JSON()))
    op.add_column("visual_threads", sa.Column("label", sa.String(60)))
    op.add_column("visual_pins", sa.Column("group_name", sa.String(60)))
    op.add_column("Announcements", sa.Column("pinned_at", sa.DateTime()))
    op.create_table(
        "room_tasks",
        sa.Column("id", sa.Integer(), primary_key=True),
        foreign_id("room_id", "rooms"),
        foreign_id("creator_id", "users", nullable=True),
        foreign_id("assignee_id", "users", nullable=True),
        sa.Column("title", sa.String(150), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("status", sa.String(16), nullable=False),
        sa.Column("priority", sa.String(8), nullable=False),
        sa.Column("category", sa.String(16), nullable=False),
        sa.Column("checklist", sa.JSON(), nullable=False),
        sa.Column("due_at", sa.DateTime()),
        sa.Column("source", sa.JSON()),
        sa.Column("created_at", sa.DateTime(), nullable=False),
    )
    op.create_index("ix_room_task_room_due", "room_tasks", ["room_id", "due_at"])
    op.create_table("room_alert_settings", foreign_id("room_id", "rooms", primary_key=True),
                    foreign_id("user_id", "users", primary_key=True))
    op.create_table(
        "room_alerts",
        sa.Column("id", sa.Integer(), primary_key=True),
        foreign_id("room_id", "rooms"),
        foreign_id("user_id", "users"),
        sa.Column("event_key", sa.String(100), nullable=False),
        sa.Column("kind", sa.String(20), nullable=False),
        sa.Column("group_key", sa.String(55), nullable=False),
        sa.Column("title", sa.String(150), nullable=False),
        sa.Column("source", sa.JSON(), nullable=False),
        sa.Column("read_at", sa.DateTime()),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.UniqueConstraint("user_id", "room_id", "event_key", name="uq_room_alert_event"),
    )
    op.create_index("ix_room_alert_user_id", "room_alerts", ["user_id", "id"])


def downgrade():
    for table in ("room_alerts", "room_alert_settings", "room_tasks"):
        op.drop_table(table)
    for table, fields in {
        "Announcements": ("pinned_at",),
        "visual_pins": ("group_name",),
        "visual_threads": ("label",),
        "room_messages": ("work_source", "resolved_at", "is_question"),
    }.items():
        for field in fields:
            op.drop_column(table, field)
    with op.batch_alter_table("users") as batch:
        batch.drop_constraint("uq_users_github_id", type_="unique")
        for field in ("session_version", "github_login", "github_id"):
            batch.drop_column(field)
    with op.batch_alter_table("rooms") as batch:
        batch.drop_constraint("uq_rooms_invite_code", type_="unique")
        batch.drop_column("invite_code")
