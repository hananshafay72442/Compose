"""Store shared Visual Board canvas coordinates."""
from alembic import op
import sqlalchemy as sa

revision = '74ac25e81c16'
down_revision = '61ae0531d885'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('visual_pins', sa.Column('canvas_x', sa.Integer(), nullable=True))
    op.add_column('visual_pins', sa.Column('canvas_y', sa.Integer(), nullable=True))


def downgrade():
    op.drop_column('visual_pins', 'canvas_y')
    op.drop_column('visual_pins', 'canvas_x')
