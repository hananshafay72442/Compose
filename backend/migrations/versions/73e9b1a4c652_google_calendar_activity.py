"""Remember the personal calendar version last served to Google's importer."""
from alembic import op
import sqlalchemy as sa

revision = '73e9b1a4c652'
down_revision = '1e8f5c92a40b'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('personal_calendar_subscriptions', sa.Column('google_fetched_at', sa.DateTime(), nullable=True))
    op.add_column('personal_calendar_subscriptions', sa.Column('google_feed_digest', sa.String(64), nullable=True))


def downgrade():
    with op.batch_alter_table('personal_calendar_subscriptions') as batch:
        batch.drop_column('google_feed_digest')
        batch.drop_column('google_fetched_at')
