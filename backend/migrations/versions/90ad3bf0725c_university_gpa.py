"""University room grading rules and private member calculations."""
from alembic import op
import sqlalchemy as sa

revision = '90ad3bf0725c'
down_revision = '73e9b1a4c652'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        'room_gpa',
        sa.Column('room_id', sa.Integer(), sa.ForeignKey('rooms.id', ondelete='CASCADE'), primary_key=True),
        sa.Column('version', sa.Integer(), nullable=False),
        sa.Column('rules', sa.JSON(), nullable=False),
        sa.Column('courses', sa.JSON(), nullable=False),
    )
    op.create_table(
        'member_gpa',
        sa.Column('room_id', sa.Integer(), primary_key=True),
        sa.Column('user_id', sa.Integer(), primary_key=True),
        sa.Column('version', sa.Integer(), nullable=False),
        sa.Column('courses', sa.JSON(), nullable=False),
        sa.Column('hidden', sa.JSON(), nullable=False),
        sa.ForeignKeyConstraint(['room_id', 'user_id'], ['room_members.room_id', 'room_members.user_id'],
                                ondelete='CASCADE'),
    )


def downgrade():
    op.drop_table('member_gpa')
    op.drop_table('room_gpa')
