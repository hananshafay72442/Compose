"""add room whiteboards and video workbench

Revision ID: d84b1029c315
Revises: c73a9218f214
Create Date: 2026-11-18 22:26:36.876801

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'd84b1029c315'
down_revision = 'c73a9218f214'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table('board_elements',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('room_id', sa.Integer(), nullable=False),
    sa.Column('author_id', sa.Integer(), nullable=False),
    sa.Column('action_key', sa.String(length=36), nullable=False),
    sa.Column('element', sa.JSON(), nullable=False),
    sa.Column('active', sa.Boolean(), nullable=False),
    sa.Column('created_at', sa.DateTime(), nullable=False),
    sa.ForeignKeyConstraint(['author_id'], ['users.id'], ),
    sa.ForeignKeyConstraint(['room_id'], ['rooms.id'], ),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('room_id', 'action_key', name='uq_board_room_action')
    )
    with op.batch_alter_table('board_elements', schema=None) as batch_op:
        batch_op.create_index(batch_op.f('ix_board_elements_room_id'), ['room_id'], unique=False)

    op.create_table('vw_recordings',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('room_id', sa.Integer(), nullable=False),
    sa.Column('shared_by', sa.Integer(), nullable=False),
    sa.Column('external_id', sa.String(length=128), nullable=False),
    sa.Column('source_url', sa.String(length=1000), nullable=True),
    sa.Column('title', sa.String(length=255), nullable=True),
    sa.Column('version', sa.Integer(), nullable=False),
    sa.Column('duration_seconds', sa.Integer(), nullable=True),
    sa.Column('created_at', sa.DateTime(), nullable=False),
    sa.Column('updated_at', sa.DateTime(), nullable=False),
    sa.ForeignKeyConstraint(['room_id'], ['rooms.id'], ),
    sa.ForeignKeyConstraint(['shared_by'], ['users.id'], ),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('room_id', 'external_id', 'version', name='uq_vw_room_video_version')
    )
    with op.batch_alter_table('vw_recordings', schema=None) as batch_op:
        batch_op.create_index(batch_op.f('ix_vw_recordings_room_id'), ['room_id'], unique=False)

    op.create_table('vw_notes',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('recording_id', sa.Integer(), nullable=False),
    sa.Column('parent_id', sa.Integer(), nullable=True),
    sa.Column('author_id', sa.Integer(), nullable=False),
    sa.Column('author_name', sa.String(length=80), nullable=False),
    sa.Column('title', sa.String(length=200), nullable=True),
    sa.Column('content', sa.Text(), nullable=False),
    sa.Column('kind', sa.String(length=16), nullable=False),
    sa.Column('timestamp_seconds', sa.Integer(), nullable=False),
    sa.Column('mentions', sa.JSON(), nullable=False),
    sa.Column('resolved', sa.Boolean(), nullable=False),
    sa.Column('resolved_at', sa.DateTime(), nullable=True),
    sa.Column('resolved_by', sa.String(length=80), nullable=True),
    sa.Column('document_id', sa.String(length=128), nullable=True),
    sa.Column('document_label', sa.String(length=255), nullable=True),
    sa.Column('created_at', sa.DateTime(), nullable=False),
    sa.Column('updated_at', sa.DateTime(), nullable=False),
    sa.ForeignKeyConstraint(['author_id'], ['users.id'], ),
    sa.ForeignKeyConstraint(['parent_id'], ['vw_notes.id'], ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['recording_id'], ['vw_recordings.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id')
    )
    with op.batch_alter_table('vw_notes', schema=None) as batch_op:
        batch_op.create_index(batch_op.f('ix_vw_notes_author_id'), ['author_id'], unique=False)
        batch_op.create_index(batch_op.f('ix_vw_notes_parent_id'), ['parent_id'], unique=False)
        batch_op.create_index(batch_op.f('ix_vw_notes_recording_id'), ['recording_id'], unique=False)
        batch_op.create_index(batch_op.f('ix_vw_notes_timestamp_seconds'), ['timestamp_seconds'], unique=False)

    op.create_table('vw_tasks',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('source_note_id', sa.Integer(), nullable=False),
    sa.Column('title', sa.String(length=255), nullable=False),
    sa.Column('description', sa.Text(), nullable=True),
    sa.Column('assignee', sa.String(length=80), nullable=True),
    sa.Column('status', sa.String(length=24), nullable=False),
    sa.Column('priority', sa.String(length=16), nullable=False),
    sa.Column('due_date', sa.Date(), nullable=True),
    sa.Column('created_at', sa.DateTime(), nullable=False),
    sa.Column('completed_at', sa.DateTime(), nullable=True),
    sa.ForeignKeyConstraint(['source_note_id'], ['vw_notes.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id')
    )
    with op.batch_alter_table('vw_tasks', schema=None) as batch_op:
        batch_op.create_index(batch_op.f('ix_vw_tasks_source_note_id'), ['source_note_id'], unique=False)

    with op.batch_alter_table('rooms', schema=None) as batch_op:
        batch_op.add_column(sa.Column('whiteboard_enabled', sa.Boolean(), server_default=sa.false(), nullable=False))
        batch_op.add_column(sa.Column('whiteboard_mode', sa.String(length=16), server_default='all', nullable=False))
        batch_op.add_column(sa.Column('video_sharing_mode', sa.String(length=16), server_default='admins', nullable=False))

    op.execute(sa.text("UPDATE rooms SET whiteboard_enabled = true WHERE preset = 'project'"))
    with op.batch_alter_table('rooms') as batch_op:
        batch_op.alter_column('whiteboard_enabled', existing_type=sa.Boolean(), server_default=None)
        batch_op.alter_column('whiteboard_mode', existing_type=sa.String(16), server_default=None)
        batch_op.alter_column('video_sharing_mode', existing_type=sa.String(16), server_default=None)



def downgrade():
    with op.batch_alter_table('rooms', schema=None) as batch_op:
        batch_op.drop_column('video_sharing_mode')
        batch_op.drop_column('whiteboard_mode')
        batch_op.drop_column('whiteboard_enabled')

    with op.batch_alter_table('vw_tasks', schema=None) as batch_op:
        batch_op.drop_index(batch_op.f('ix_vw_tasks_source_note_id'))

    op.drop_table('vw_tasks')
    with op.batch_alter_table('vw_notes', schema=None) as batch_op:
        batch_op.drop_index(batch_op.f('ix_vw_notes_timestamp_seconds'))
        batch_op.drop_index(batch_op.f('ix_vw_notes_recording_id'))
        batch_op.drop_index(batch_op.f('ix_vw_notes_parent_id'))
        batch_op.drop_index(batch_op.f('ix_vw_notes_author_id'))

    op.drop_table('vw_notes')
    with op.batch_alter_table('vw_recordings', schema=None) as batch_op:
        batch_op.drop_index(batch_op.f('ix_vw_recordings_room_id'))

    op.drop_table('vw_recordings')
    with op.batch_alter_table('board_elements', schema=None) as batch_op:
        batch_op.drop_index(batch_op.f('ix_board_elements_room_id'))

    op.drop_table('board_elements')
