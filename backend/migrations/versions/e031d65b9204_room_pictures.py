"""Optional room pictures with defaults resolved from the room type."""
from alembic import op
import sqlalchemy as sa
revision = 'e031d65b9204'
down_revision = 'd920e471b501'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('rooms', sa.Column('avatar', sa.String(24), nullable=True))


def downgrade():
    op.drop_column('rooms', 'avatar')
