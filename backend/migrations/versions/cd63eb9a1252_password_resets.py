"""Durable password recovery requests and single-use hashed tokens."""
from alembic import op
import sqlalchemy as sa

revision = 'cd63eb9a1252'
down_revision = 'bb52da8f0141'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table('password_resets',
        sa.Column('email', sa.String(254), primary_key=True),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=True),
        sa.Column('token_hash', sa.String(64), unique=True, nullable=True),
        sa.Column('session_version', sa.Integer(), nullable=True),
        sa.Column('requested_at', sa.DateTime(), nullable=False),
        sa.Column('expires_at', sa.DateTime(), nullable=False),
        sa.Column('queued', sa.Boolean(), nullable=False))
    op.create_index('ix_password_resets_expires_at', 'password_resets', ['expires_at'])


def downgrade():
    op.drop_table('password_resets')
