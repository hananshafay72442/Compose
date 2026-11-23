"""Store message replies and validated room mentions without changing old messages."""
from alembic import op
import sqlalchemy as sa

revision = '07a4352f9648'
down_revision = 'f06d3241e537'
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table('room_messages') as batch:
        batch.add_column(sa.Column('reply_to_id', sa.Integer(), nullable=True))
        batch.add_column(sa.Column('mentions', sa.JSON(), nullable=True))
        batch.create_foreign_key('fk_room_messages_reply_to_id', 'room_messages', ['reply_to_id'], ['id'], ondelete='SET NULL')
        batch.create_index('ix_room_messages_reply_to_id', ['reply_to_id'])


def downgrade():
    with op.batch_alter_table('room_messages') as batch:
        batch.drop_index('ix_room_messages_reply_to_id')
        batch.drop_constraint('fk_room_messages_reply_to_id', type_='foreignkey')
        batch.drop_column('mentions')
        batch.drop_column('reply_to_id')
