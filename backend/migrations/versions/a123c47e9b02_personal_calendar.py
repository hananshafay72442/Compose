"""Personal calendar subscriptions, date-only deadlines and submission proof."""
import sqlalchemy as sa
from alembic import op
revision = 'a123c47e9b02'
down_revision = 'a045bbce7c8a'
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table('room_deadlines') as batch:
        batch.add_column(sa.Column('due_date', sa.Date(), nullable=True))
        batch.add_column(sa.Column('due_timezone', sa.String(64), nullable=True))
    with op.batch_alter_table('moodle_activities') as batch:
        batch.add_column(sa.Column('submitted_at', sa.DateTime(), nullable=True))
    op.create_table('personal_calendar_subscriptions',
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='CASCADE'), primary_key=True),
        sa.Column('token_hash', sa.String(64), nullable=False, unique=True))


def downgrade():
    op.drop_table('personal_calendar_subscriptions')
    with op.batch_alter_table('moodle_activities') as batch:
        batch.drop_column('submitted_at')
    with op.batch_alter_table('room_deadlines') as batch:
        batch.drop_column('due_timezone')
        batch.drop_column('due_date')
