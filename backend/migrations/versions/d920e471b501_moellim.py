"""Private Moodle connections, synchronized activities and durable push jobs."""
from alembic import op
import sqlalchemy as sa
revision = 'd920e471b501'
down_revision = 'c89a1e720b35'
branch_labels = None
depends_on = None

def upgrade():
    op.create_table('moodle_connections',
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id'), primary_key=True),
        sa.Column('token_ciphertext', sa.Text(), nullable=False),
        sa.Column('remote_user_id', sa.Integer(), nullable=False),
        sa.Column('display_name', sa.String(200), nullable=False),
        sa.Column('enabled', sa.Boolean(), nullable=False), sa.Column('notify', sa.Boolean(), nullable=False),
        sa.Column('last_sync_at', sa.DateTime()), sa.Column('next_sync_at', sa.DateTime(), nullable=False),
        sa.Column('lease_until', sa.DateTime()), sa.Column('error', sa.String(500)))
    op.create_index('ix_moodle_connections_next_sync_at','moodle_connections',['next_sync_at'])
    op.create_table('moodle_activities',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id'), nullable=False),
        sa.Column('source_key', sa.String(100), nullable=False), sa.Column('kind', sa.String(30), nullable=False),
        sa.Column('title', sa.String(250), nullable=False), sa.Column('course', sa.String(250), nullable=False),
        sa.Column('description', sa.Text(), nullable=False), sa.Column('url', sa.String(1000), nullable=False),
        sa.Column('due_at', sa.DateTime()), sa.Column('created_at', sa.DateTime(), nullable=False),
        sa.Column('notified', sa.Boolean(), nullable=False), sa.Column('read_at', sa.DateTime()),
        sa.UniqueConstraint('user_id','source_key',name='uq_moodle_activity'))
    op.create_index('ix_moodle_activities_user_id','moodle_activities',['user_id'])
    op.create_table('moodle_push_deliveries', sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('activity_id', sa.Integer(), sa.ForeignKey('moodle_activities.id',ondelete='CASCADE'),nullable=False),
        sa.Column('subscription_id', sa.Integer(), sa.ForeignKey('push_subscriptions.id',ondelete='CASCADE'),nullable=False),
        sa.Column('attempts', sa.Integer(),nullable=False),sa.Column('available_at',sa.DateTime(),nullable=False),
        sa.Column('sent_at',sa.DateTime()),sa.UniqueConstraint('activity_id','subscription_id',name='uq_moodle_push'))
    op.create_index('ix_moodle_push_deliveries_available_at','moodle_push_deliveries',['available_at'])

def downgrade():
    op.drop_table('moodle_push_deliveries')
    op.drop_table('moodle_activities')
    op.drop_table('moodle_connections')
