"""Moellim account username."""
from alembic import op
import sqlalchemy as sa
revision = 'a82e5d1c0937'
down_revision = 'f142ae760315'
branch_labels = None
depends_on = None

def upgrade():
    op.add_column('moodle_connections', sa.Column('remote_username', sa.String(254), nullable=True))

def downgrade():
    op.drop_column('moodle_connections', 'remote_username')
