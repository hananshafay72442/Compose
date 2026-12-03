"""Store support conversations and administrative status history."""
from alembic import op
import sqlalchemy as sa

revision = 'b67a9012fe34'
down_revision = 'a123c47e9b02'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table('support_activity',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('ticket_id', sa.Integer(), sa.ForeignKey('support_tickets.id', ondelete='CASCADE'), nullable=False),
        sa.Column('actor_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
        sa.Column('kind', sa.String(12), nullable=False),
        sa.Column('body', sa.Text(), nullable=False),
        sa.Column('client_id', sa.String(36), nullable=True),
        sa.Column('created_at', sa.DateTime(), nullable=False),
        sa.Column('email_available_at', sa.DateTime(), nullable=True),
        sa.Column('email_attempts', sa.Integer(), server_default='0', nullable=False),
        sa.Column('email_sent_at', sa.DateTime(), nullable=True),
        sa.UniqueConstraint('ticket_id', 'client_id', name='uq_support_activity_client'))
    op.create_index('ix_support_activity_ticket_id', 'support_activity', ['ticket_id'])
    op.create_index('ix_support_activity_email_available_at', 'support_activity', ['email_available_at'])


def downgrade():
    op.drop_table('support_activity')
