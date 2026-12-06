"""Move support tickets to the three-state review workflow."""
from alembic import op

revision = 'fa72b819c4d0'
down_revision = 'f2a19b7e6430'
branch_labels = None
depends_on = None


def upgrade():
    op.execute("UPDATE support_tickets SET status = 'pending' WHERE status = 'open'")
    op.execute("UPDATE support_activity SET body = 'pending' WHERE kind = 'status' AND body = 'open'")


def downgrade():
    op.execute("UPDATE support_activity SET body = 'open' WHERE kind = 'status' AND body = 'pending'")
    op.execute("UPDATE support_tickets SET status = 'open' WHERE status = 'pending'")
