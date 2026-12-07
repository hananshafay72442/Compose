"""University calendar metadata and date-only deadlines.

Revision ID: e18b3c41f902
Revises: 3c71e9b04a62
"""
from alembic import op
import sqlalchemy as sa

revision = 'e18b3c41f902'
down_revision = '3c71e9b04a62'
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table('moodle_connections') as batch:
        batch.add_column(sa.Column('details_json', sa.Text(), nullable=True))
        batch.add_column(sa.Column('sync_failures', sa.Integer(), nullable=False, server_default='0'))
    with op.batch_alter_table('moodle_activities') as batch:
        batch.add_column(sa.Column('due_date', sa.Date(), nullable=True))


def downgrade():
    with op.batch_alter_table('moodle_activities') as batch:
        batch.drop_column('due_date')
    with op.batch_alter_table('moodle_connections') as batch:
        batch.drop_column('sync_failures')
        batch.drop_column('details_json')
