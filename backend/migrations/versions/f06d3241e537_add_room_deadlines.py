"""Add separate room deadlines without changing existing events.

Revision ID: f06d3241e537
Revises: 5dcc74b79da3
"""
from alembic import op
import sqlalchemy as sa

revision = 'f06d3241e537'
down_revision = '5dcc74b79da3'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table('room_deadlines',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('room_id', sa.Integer(), nullable=False),
        sa.Column('creator_id', sa.Integer(), nullable=False),
        sa.Column('title', sa.String(150), nullable=False),
        sa.Column('description', sa.Text(), nullable=False),
        sa.Column('due_at', sa.DateTime(), nullable=False),
        sa.Column('completed_at', sa.DateTime(), nullable=True),
        sa.Column('created_at', sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(['room_id'], ['rooms.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['creator_id'], ['users.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'))
    op.create_index('ix_deadlines_room_due', 'room_deadlines', ['room_id', 'due_at'])


def downgrade():
    op.drop_index('ix_deadlines_room_due', table_name='room_deadlines')
    op.drop_table('room_deadlines')
