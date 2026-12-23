"""Remember each member's current semester in a university room."""
from alembic import op
import sqlalchemy as sa

revision = '4d6b5d01c8ae'
down_revision = '90ad3bf0725c'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('member_gpa', sa.Column('current_semester', sa.Integer(), nullable=False, server_default='1'))


def downgrade():
    with op.batch_alter_table('member_gpa') as batch:
        batch.drop_column('current_semester')
