"""Track the last editor of a resource file."""
from alembic import op
import sqlalchemy as sa

revision = '18c5b910f2ad'
down_revision = '739de36a16c4'
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table('resource_files') as batch:
        batch.add_column(sa.Column('edited_by_id', sa.Integer(), nullable=True))
        batch.add_column(sa.Column('edited_at', sa.DateTime(), nullable=True))
        batch.create_foreign_key('fk_resource_files_editor', 'users', ['edited_by_id'], ['id'], ondelete='SET NULL')


def downgrade():
    with op.batch_alter_table('resource_files') as batch:
        batch.drop_constraint('fk_resource_files_editor', type_='foreignkey')
        batch.drop_column('edited_at')
        batch.drop_column('edited_by_id')
