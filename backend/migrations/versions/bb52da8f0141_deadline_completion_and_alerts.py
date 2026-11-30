"""Personal deadline completion and independent deadline reminder stages."""
from alembic import op
import sqlalchemy as sa

revision = 'bb52da8f0141'
down_revision = 'aa41c9e7d230'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('user_settings', sa.Column('deadline_fifteen_enabled', sa.Boolean(), nullable=False, server_default='1'))
    op.add_column('user_settings', sa.Column('deadline_due_enabled', sa.Boolean(), nullable=False, server_default='1'))
    op.add_column('moodle_activities', sa.Column('completed_at', sa.DateTime(), nullable=True))
    op.create_table('deadline_completions',
        sa.Column('deadline_id', sa.Integer(), sa.ForeignKey('room_deadlines.id', ondelete='CASCADE'), primary_key=True),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='CASCADE'), primary_key=True),
        sa.Column('completed_at', sa.DateTime(), nullable=False))
    op.create_index('ix_deadline_completions_user_id', 'deadline_completions', ['user_id'])
    with op.batch_alter_table('moodle_push_deliveries') as batch:
        batch.add_column(sa.Column('event_key', sa.String(150), nullable=False, server_default='activity'))
        # Keep a leading activity_id index available for MySQL's foreign key.
        batch.create_unique_constraint('uq_moodle_push_event', ['activity_id', 'subscription_id', 'event_key'])
        batch.drop_constraint('uq_moodle_push', type_='unique')


def downgrade():
    # Restore one legacy delivery per activity/device before reinstating uniqueness.
    bind = op.get_bind()
    bind.execute(sa.text("DELETE FROM moodle_push_deliveries WHERE event_key <> 'activity'"))
    with op.batch_alter_table('moodle_push_deliveries') as batch:
        batch.create_unique_constraint('uq_moodle_push', ['activity_id', 'subscription_id'])
        batch.drop_constraint('uq_moodle_push_event', type_='unique')
        batch.drop_column('event_key')
    op.drop_table('deadline_completions')
    op.drop_column('moodle_activities', 'completed_at')
    op.drop_column('user_settings', 'deadline_due_enabled')
    op.drop_column('user_settings', 'deadline_fifteen_enabled')
