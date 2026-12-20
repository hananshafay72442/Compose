"""Track the line ranges changed in a resource file's last edit."""
from alembic import op
import sqlalchemy as sa

revision = '1e8f5c92a40b'
down_revision = '18c5b910f2ad'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('resource_files', sa.Column('code_changes', sa.JSON(), nullable=True))


def downgrade():
    with op.batch_alter_table('resource_files') as batch:
        batch.drop_column('code_changes')
