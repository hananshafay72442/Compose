"""Add optional Visual Board subheadings."""
from alembic import op
import sqlalchemy as sa

revision = 'dba91d82d9ef'
down_revision = '54a90c12fe31'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('visual_pins', sa.Column('subheading', sa.String(60), nullable=True))


def downgrade():
    op.drop_column('visual_pins', 'subheading')
