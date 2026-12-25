"""Store first views of individual room messages."""
from alembic import op
import sqlalchemy as sa

revision = 'b6d9e40f2a13'
down_revision = 'c51ab4fc190c'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        'message_receipts',
        sa.Column('message_id', sa.Integer(), sa.ForeignKey('room_messages.id', ondelete='CASCADE'), primary_key=True),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='CASCADE'), primary_key=True),
        sa.Column('seen_at', sa.DateTime(), nullable=False),
    )


def downgrade():
    op.drop_table('message_receipts')
