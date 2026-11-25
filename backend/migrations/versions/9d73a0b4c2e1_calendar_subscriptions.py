"""Add revocable personal calendar subscription links."""
import sqlalchemy as sa
from alembic import op

revision = '9d73a0b4c2e1'
down_revision = '2e51b38d4a90'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        'calendar_subscriptions',
        sa.Column('room_id', sa.Integer(), primary_key=True),
        sa.Column('user_id', sa.Integer(), primary_key=True),
        sa.Column('token_hash', sa.String(64), nullable=False, unique=True),
        sa.ForeignKeyConstraint(['room_id', 'user_id'],
                                ['room_members.room_id', 'room_members.user_id'],
                                name='fk_calendar_subscription_member', ondelete='CASCADE'),
    )


def downgrade():
    op.drop_table('calendar_subscriptions')
