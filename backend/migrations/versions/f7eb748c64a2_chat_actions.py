"""Add message edits, reactions, and scheduled sends."""

from alembic import op
import sqlalchemy as sa

revision = 'f7eb748c64a2'
down_revision = 'd8124ce9b630'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('room_messages', sa.Column('edited_at', sa.DateTime()))
    op.add_column('room_messages', sa.Column('forwarded', sa.Boolean(), nullable=False, server_default=sa.false()))
    op.create_table(
        'message_reactions',
        sa.Column('message_id', sa.Integer(), sa.ForeignKey('room_messages.id', ondelete='CASCADE'), primary_key=True),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='CASCADE'), primary_key=True),
        sa.Column('emoji', sa.String(16), nullable=False),
    )
    op.create_table(
        'scheduled_messages',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('group_id', sa.Integer(), sa.ForeignKey('room_groups.id', ondelete='CASCADE'), nullable=False),
        sa.Column('sender_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False, index=True),
        sa.Column('client_id', sa.String(36), nullable=False),
        sa.Column('body', sa.Text(), nullable=False),
        sa.Column('reply_to_id', sa.Integer()),
        sa.Column('mention_ids', sa.JSON(), nullable=False),
        sa.Column('send_at', sa.DateTime(), nullable=False),
        sa.Column('failure', sa.String(300)),
        sa.UniqueConstraint('group_id', 'sender_id', 'client_id', name='uq_scheduled_message_client'),
        sa.Index('ix_scheduled_messages_due', 'failure', 'send_at'),
    )


def downgrade():
    op.drop_table('scheduled_messages')
    op.drop_table('message_reactions')
    op.drop_column('room_messages', 'forwarded')
    op.drop_column('room_messages', 'edited_at')
