"""Connect Visual Board pins with shared threads."""

import sqlalchemy as sa
from alembic import op

revision = '93e024c5b7af'
down_revision = '351c7e904f2a'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        'visual_threads',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('room_id', sa.Integer(), sa.ForeignKey('rooms.id', ondelete='CASCADE'), nullable=False),
        sa.Column('pin_a_id', sa.Integer(), sa.ForeignKey('visual_pins.id', ondelete='CASCADE'), nullable=False),
        sa.Column('pin_b_id', sa.Integer(), sa.ForeignKey('visual_pins.id', ondelete='CASCADE'), nullable=False),
        sa.Column('creator_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='SET NULL')),
        sa.UniqueConstraint('room_id', 'pin_a_id', 'pin_b_id', name='uq_visual_threads_pair'),
    )


def downgrade():
    op.drop_table('visual_threads')
