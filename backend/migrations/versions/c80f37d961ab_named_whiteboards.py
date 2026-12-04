"""Named whiteboards; existing drawings remain on a room's first board."""
from alembic import op
import sqlalchemy as sa

revision = 'c80f37d961ab'
down_revision = 'b67a9012fe34'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table('room_whiteboards',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('room_id', sa.Integer(), sa.ForeignKey('rooms.id', ondelete='CASCADE'), nullable=False),
        sa.Column('creator_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
        sa.Column('title', sa.String(80), nullable=False),
        sa.Column('created_at', sa.DateTime(), nullable=False))
    op.create_index('ix_room_whiteboards_room_id', 'room_whiteboards', ['room_id'])
    with op.batch_alter_table('board_elements') as batch:
        batch.add_column(sa.Column('board_id', sa.Integer(), nullable=True))
        batch.create_foreign_key('fk_board_elements_board_id', 'room_whiteboards', ['board_id'], ['id'], ondelete='CASCADE')
        batch.create_index('ix_board_elements_board_id', ['board_id'])
    connection = op.get_bind()
    elements = sa.table('board_elements', sa.column('room_id', sa.Integer()), sa.column('board_id', sa.Integer()))
    boards = sa.table('room_whiteboards', sa.column('id', sa.Integer()), sa.column('room_id', sa.Integer()), sa.column('title', sa.String()), sa.column('created_at', sa.DateTime()))
    connection.execute(boards.insert().from_select(['room_id', 'title', 'created_at'],
        sa.select(elements.c.room_id, sa.literal('Whiteboard'), sa.func.current_timestamp()).distinct()))
    connection.execute(elements.update().values(board_id=sa.select(boards.c.id).where(boards.c.room_id == elements.c.room_id).scalar_subquery()))


def downgrade():
    with op.batch_alter_table('board_elements') as batch:
        batch.drop_index('ix_board_elements_board_id')
        batch.drop_constraint('fk_board_elements_board_id', type_='foreignkey')
        batch.drop_column('board_id')
    op.drop_index('ix_room_whiteboards_room_id', table_name='room_whiteboards')
    op.drop_table('room_whiteboards')
