"""Remember workspace and first-room tutorial dismissal per account."""
from alembic import op
import sqlalchemy as sa

revision = '3c71e9b04a62'
down_revision = 'fa72b819c4d0'
branch_labels = None
depends_on = None


def upgrade():
    # Existing accounts are not interrupted; signup explicitly opts new accounts in.
    op.add_column('user_settings', sa.Column('workspace_tour_seen', sa.Boolean(), server_default=sa.true(), nullable=False))
    op.add_column('user_settings', sa.Column('room_tour_seen', sa.Boolean(), server_default=sa.true(), nullable=False))


def downgrade():
    op.drop_column('user_settings', 'room_tour_seen')
    op.drop_column('user_settings', 'workspace_tour_seen')
