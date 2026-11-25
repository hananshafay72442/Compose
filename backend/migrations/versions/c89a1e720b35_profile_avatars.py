"""Add optional profile avatar selection."""
from alembic import op
import sqlalchemy as sa
revision = 'c89a1e720b35'
down_revision = 'f7eb748c64a2'
branch_labels = None
depends_on = None

def upgrade():
    op.add_column('users', sa.Column('avatar', sa.String(24), nullable=True))

def downgrade():
    op.drop_column('users', 'avatar')
