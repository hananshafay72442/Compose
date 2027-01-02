"""Let a connecting admin opt a room into new Moellim upload headings."""
from alembic import op
import sqlalchemy as sa

revision = 'c782e6a3f094'
down_revision = 'b6d9e40f2a13'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('university_room_links', sa.Column('announce_uploads', sa.Boolean(),
                                                      nullable=False, server_default=sa.false()))


def downgrade():
    op.drop_column('university_room_links', 'announce_uploads')
