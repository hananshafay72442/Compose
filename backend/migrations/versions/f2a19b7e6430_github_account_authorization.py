"""Encrypted account GitHub App authorization."""
from alembic import op
import sqlalchemy as sa
revision = 'f2a19b7e6430'
down_revision = 'e3b90a4c6721'
branch_labels = None
depends_on = None
def upgrade():
    op.add_column('users', sa.Column('github_app_authorization', sa.Text(), nullable=True))
def downgrade():
    op.drop_column('users', 'github_app_authorization')
