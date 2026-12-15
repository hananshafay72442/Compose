"""Backfill natural title order so SQL can sort before paginating resources."""
from alembic import op
import sqlalchemy as sa

from app.models.library import library_name_key

revision = '63c84c3a5b17'
down_revision = '2f4c1e90ab63'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('room_resources', sa.Column('title_key', sa.String(600), nullable=False, server_default=''))
    bind = op.get_bind()
    query = sa.text('SELECT id, title FROM room_resources WHERE id > :last_id ORDER BY id LIMIT 500')
    update = sa.text('UPDATE room_resources SET title_key = :title_key WHERE id = :id')
    last_id = 0
    while rows := bind.execute(query, {'last_id': last_id}).all():
        bind.execute(update, [{'id': row.id, 'title_key': library_name_key(row.title)} for row in rows])
        last_id = rows[-1].id


def downgrade():
    op.drop_column('room_resources', 'title_key')
