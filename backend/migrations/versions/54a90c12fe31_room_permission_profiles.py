"""Add room permission profiles, member access, and capability requests."""
from alembic import op
import sqlalchemy as sa

revision = "54a90c12fe31"
down_revision = "4d18f1bc7aa9"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table("room_permission_profiles",
        sa.Column("room_id", sa.Integer(), sa.ForeignKey("rooms.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("profiles", sa.JSON(), nullable=False))
    op.create_table("room_member_access",
        sa.Column("room_id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), primary_key=True),
        sa.Column("profile", sa.String(40)),
        sa.Column("overrides", sa.JSON(), nullable=False),
        sa.Column("suspended_until", sa.DateTime()),
        sa.Column("suspension_reason", sa.String(500)),
        sa.ForeignKeyConstraint(["room_id", "user_id"], ["room_members.room_id", "room_members.user_id"], ondelete="CASCADE"))
    op.create_index("ix_member_access_expiry", "room_member_access", ["suspended_until"])
    op.create_table("room_permission_requests",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("room_id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("capability", sa.String(40), nullable=False),
        sa.Column("reason", sa.String(500), nullable=False),
        sa.Column("status", sa.String(16), nullable=False),
        sa.Column("pending_marker", sa.Integer()),
        sa.Column("reviewer_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL")),
        sa.Column("decision_reason", sa.String(500)),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("decided_at", sa.DateTime()),
        sa.ForeignKeyConstraint(["room_id", "user_id"], ["room_members.room_id", "room_members.user_id"], ondelete="CASCADE"),
        sa.UniqueConstraint("room_id", "user_id", "capability", "pending_marker", name="uq_permission_pending"))
    op.create_index("ix_permission_request_queue", "room_permission_requests", ["room_id", "status", "id"])


def downgrade():
    op.drop_table("room_permission_requests")
    op.drop_table("room_member_access")
    op.drop_table("room_permission_profiles")
