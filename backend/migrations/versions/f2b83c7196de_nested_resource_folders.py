"""Nested resource folders, retaining existing folders at the library root."""
from alembic import op
import sqlalchemy as sa

revision = 'f2b83c7196de'
down_revision = 'c04a72bd3159'
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table('resource_folders') as batch:
        batch.add_column(sa.Column('parent_id', sa.Integer(), nullable=True))
        batch.create_foreign_key('fk_resource_folder_parent', 'resource_folders', ['parent_id'], ['id'], ondelete='CASCADE')
        batch.drop_constraint('uq_resource_folder', type_='unique')
        batch.create_unique_constraint('uq_resource_folder_sibling', ['room_id', 'parent_id', 'name'])
        batch.create_index('ix_resource_folders_parent_id', ['parent_id'])


def downgrade():
    bind = op.get_bind()
    if bind.scalar(sa.text('SELECT COUNT(*) FROM resource_folders WHERE parent_id IS NOT NULL')):
        raise RuntimeError('Flatten nested folders before downgrading the resource library.')
    with op.batch_alter_table('resource_folders') as batch:
        batch.drop_index('ix_resource_folders_parent_id')
        batch.drop_constraint('uq_resource_folder_sibling', type_='unique')
        batch.drop_constraint('fk_resource_folder_parent', type_='foreignkey')
        batch.drop_column('parent_id')
        batch.create_unique_constraint('uq_resource_folder', ['room_id', 'name'])
