"""Queue email delivery for newly submitted support tickets."""
from alembic import op
import sqlalchemy as sa

revision = 'a045bbce7c8a'
down_revision = 'd87f1a4c620b'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('support_tickets', sa.Column('email_available_at', sa.DateTime(), nullable=True))
    op.add_column('support_tickets', sa.Column('email_attempts', sa.Integer(), server_default='0', nullable=False))
    op.add_column('support_tickets', sa.Column('email_sent_at', sa.DateTime(), nullable=True))
    op.create_index('ix_support_tickets_email_available_at', 'support_tickets', ['email_available_at'])


def downgrade():
    op.drop_index('ix_support_tickets_email_available_at', table_name='support_tickets')
    op.drop_column('support_tickets', 'email_sent_at')
    op.drop_column('support_tickets', 'email_attempts')
    op.drop_column('support_tickets', 'email_available_at')
