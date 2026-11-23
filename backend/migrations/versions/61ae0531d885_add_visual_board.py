"""Add room pins and pin comments for the Visual Board."""
from alembic import op
import sqlalchemy as sa

revision = '61ae0531d885'
down_revision = '07a4352f9648'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        'visual_pins',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('room_id', sa.Integer(), sa.ForeignKey('rooms.id', ondelete='CASCADE'), nullable=False),
        sa.Column('creator_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='SET NULL')),
        sa.Column('kind', sa.String(16), nullable=False),
        sa.Column('lane', sa.String(16), nullable=False),
        sa.Column('color', sa.String(16), nullable=False),
        sa.Column('position', sa.Integer(), nullable=False),
        sa.Column('source_id', sa.Integer()),
        sa.Column('content', sa.JSON(), nullable=False),
    )
    op.create_index('ix_visual_pins_room', 'visual_pins', ['room_id'])
    op.create_table(
        'visual_comments',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('pin_id', sa.Integer(), sa.ForeignKey('visual_pins.id', ondelete='CASCADE'), nullable=False),
        sa.Column('author_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='SET NULL')),
        sa.Column('body', sa.Text(), nullable=False),
        sa.Column('mentions', sa.JSON(), nullable=False),
    )
    op.create_index('ix_visual_comments_pin', 'visual_comments', ['pin_id'])


def downgrade():
    op.drop_table('visual_comments')
    op.drop_table('visual_pins')
