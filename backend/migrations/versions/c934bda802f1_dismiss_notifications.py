"""Persist inbox dismissal without deleting source activities or reminders."""
from alembic import op
import sqlalchemy as sa

revision = 'c934bda802f1'
down_revision = 'b815d0c964a2'
branch_labels = None
depends_on = None


def upgrade():
    for table in ('event_notifications', 'room_alerts', 'moodle_activities'):
        op.add_column(table, sa.Column('dismissed_at', sa.DateTime(), nullable=True))


def downgrade():
    for table in ('moodle_activities', 'room_alerts', 'event_notifications'):
        with op.batch_alter_table(table) as batch:
            batch.drop_column('dismissed_at')
