"""Shared file bytes, folder ownership and retry-safe library operations."""
from alembic import op
import sqlalchemy as sa

revision = 'b815d0c964a2'
down_revision = 'f2b83c7196de'
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    op.create_table('resource_files', sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('room_id', sa.Integer(), sa.ForeignKey('rooms.id', ondelete='CASCADE'), nullable=False),
        sa.Column('size_bytes', sa.Integer(), nullable=False))
    op.create_index('ix_resource_files_room_id', 'resource_files', ['room_id'])
    with op.batch_alter_table('resource_folders') as batch:
        batch.add_column(sa.Column('creator_id', sa.Integer(), nullable=True))
        batch.create_foreign_key('fk_resource_folder_creator', 'users', ['creator_id'], ['id'], ondelete='SET NULL')
    bind.execute(sa.text("INSERT INTO resource_files (id,room_id,size_bytes) SELECT id,room_id,size_bytes FROM room_resources WHERE kind='file'"))
    with op.batch_alter_table('room_resources') as batch:
        batch.add_column(sa.Column('file_id', sa.Integer(), nullable=True))
        batch.create_foreign_key('fk_resource_stored_file', 'resource_files', ['file_id'], ['id'], ondelete='SET NULL')
        batch.create_index('ix_room_resources_file_id', ['file_id'])
    bind.execute(sa.text("UPDATE room_resources SET file_id=id WHERE kind='file'"))
    constraint = next(c for c in sa.inspect(bind).get_foreign_keys('resource_chunks') if c['constrained_columns'] == ['resource_id'])
    with op.batch_alter_table('resource_chunks', naming_convention={'fk': 'fk_%(table_name)s_%(column_0_name)s'}) as batch:
        batch.drop_constraint(constraint['name'] or 'fk_resource_chunks_resource_id', type_='foreignkey')
        batch.alter_column('resource_id', new_column_name='file_id', existing_type=sa.Integer(), existing_nullable=False)
    with op.batch_alter_table('resource_chunks') as batch:
        batch.create_foreign_key('fk_resource_chunk_file', 'resource_files', ['file_id'], ['id'], ondelete='CASCADE')
    op.create_table('library_operations', sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('room_id', sa.Integer(), sa.ForeignKey('rooms.id', ondelete='CASCADE'), nullable=False),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('request_id', sa.String(36), nullable=False), sa.Column('signature', sa.String(64), nullable=False),
        sa.Column('result', sa.JSON(), nullable=False), sa.Column('created_at', sa.DateTime(), nullable=False),
        sa.UniqueConstraint('room_id', 'user_id', 'request_id', name='uq_library_operation_request'))


def downgrade():
    bind = op.get_bind()
    if bind.scalar(sa.text('SELECT COUNT(*) FROM room_resources WHERE file_id IS NOT NULL AND file_id <> id')):
        raise RuntimeError('Export copied file entries before downgrading shared file storage.')
    op.drop_table('library_operations')
    with op.batch_alter_table('resource_chunks') as batch:
        batch.drop_constraint('fk_resource_chunk_file', type_='foreignkey')
        batch.alter_column('file_id', new_column_name='resource_id', existing_type=sa.Integer(), existing_nullable=False)
    with op.batch_alter_table('resource_chunks') as batch:
        batch.create_foreign_key('fk_resource_chunks_resource_id', 'room_resources', ['resource_id'], ['id'], ondelete='CASCADE')
    with op.batch_alter_table('room_resources') as batch:
        batch.drop_index('ix_room_resources_file_id')
        batch.drop_constraint('fk_resource_stored_file', type_='foreignkey')
        batch.drop_column('file_id')
    with op.batch_alter_table('resource_folders') as batch:
        batch.drop_constraint('fk_resource_folder_creator', type_='foreignkey')
        batch.drop_column('creator_id')
    op.drop_table('resource_files')
