"""Let a room deadline expire as an event without changing completion records."""
from alembic import op
import sqlalchemy as sa

revision = '51fbb9a09a34'
down_revision = '63c84c3a5b17'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('room_deadlines', sa.Column('is_event', sa.Boolean(), nullable=False, server_default=sa.false()))


def downgrade():
    op.drop_column('room_deadlines', 'is_event')
