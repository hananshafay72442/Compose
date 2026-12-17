"""Track chat pins on the messages themselves."""
from alembic import op
import sqlalchemy as sa

revision = '739de36a16c4'
down_revision = '51fbb9a09a34'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('room_messages', sa.Column('pinned_at', sa.DateTime(), nullable=True))
    op.create_index('ix_room_messages_group_pin', 'room_messages', ['group_id', 'pinned_at'])


def downgrade():
    op.drop_index('ix_room_messages_group_pin', table_name='room_messages')
    op.drop_column('room_messages', 'pinned_at')
