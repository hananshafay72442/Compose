"""Add each account's deadline reminder lead time."""

import sqlalchemy as sa
from alembic import op

revision = 'c42d068fb871'
down_revision = 'f10e3a271c62'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('user_settings', sa.Column('deadline_reminder_minutes', sa.Integer(),
                                            nullable=False, server_default='1440'))


def downgrade():
    op.drop_column('user_settings', 'deadline_reminder_minutes')
