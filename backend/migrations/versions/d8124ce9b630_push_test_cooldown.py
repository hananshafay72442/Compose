"""Rate-limit device notification diagnostics."""
from alembic import op
import sqlalchemy as sa
revision='d8124ce9b630'
down_revision='c42d068fb871'
branch_labels=None
depends_on=None
def upgrade():
    op.add_column('push_subscriptions',sa.Column('last_test_at',sa.DateTime(),nullable=True))
def downgrade():
    op.drop_column('push_subscriptions','last_test_at')
