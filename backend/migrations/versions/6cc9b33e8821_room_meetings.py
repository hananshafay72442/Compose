"""Store the current meeting for each room."""

from alembic import op
import sqlalchemy as sa

revision = "6cc9b33e8821"
down_revision = "3c71e9b04a62"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "room_meetings",
        sa.Column("room_id", sa.Integer(), sa.ForeignKey("rooms.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("code", sa.String(32), nullable=False, unique=True),
        sa.Column("host_id", sa.Integer(), nullable=False),
        sa.Column("expires_at", sa.DateTime(), nullable=False),
    )


def downgrade():
    op.drop_table("room_meetings")
