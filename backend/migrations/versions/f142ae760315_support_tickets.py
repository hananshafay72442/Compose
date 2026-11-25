"""Private support reports."""
from alembic import op
import sqlalchemy as sa
revision = 'f142ae760315'
down_revision = 'e031d65b9204'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table('support_tickets', sa.Column('id',sa.Integer(),primary_key=True),
        sa.Column('user_id',sa.Integer(),sa.ForeignKey('users.id',ondelete='CASCADE'),nullable=False),
        sa.Column('kind',sa.String(12),nullable=False),sa.Column('title',sa.String(120),nullable=False),
        sa.Column('details',sa.Text(),nullable=False),sa.Column('status',sa.String(12),nullable=False),
        sa.Column('created_at',sa.DateTime(),nullable=False))
    op.create_index('ix_support_tickets_user_id','support_tickets',['user_id'])


def downgrade():
    op.drop_table('support_tickets')
