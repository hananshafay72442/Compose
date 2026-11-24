"""Store pending password signup email verifications."""

import sqlalchemy as sa
from alembic import op

revision = "351c7e904f2a"
down_revision = "0dbf2d579ace"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "email_verifications",
        sa.Column("email", sa.String(254), primary_key=True),
        sa.Column("token_hash", sa.String(64), nullable=False, unique=True),
        sa.Column("sent_at", sa.DateTime(), nullable=False),
        sa.Column("expires_at", sa.DateTime(), nullable=False),
    )
    op.create_index("ix_email_verifications_sent_at", "email_verifications", ["sent_at"])
    op.create_index("ix_email_verifications_expires_at", "email_verifications", ["expires_at"])


def downgrade():
    op.drop_table("email_verifications")
