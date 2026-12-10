"""Match university deadlines by module link across existing room and personal copies."""
from alembic import op
import sqlalchemy as sa

from app.moellim.deadline_identity import module_link_key, shared_link_key

revision = '2f4c1e90ab63'
down_revision = 'dba91d82d9ef'
branch_labels = None
depends_on = None


def backfill(bind, table, query, key_for):
    update = sa.text(f'UPDATE {table} SET link_key=:key WHERE id=:id')
    last_id = 0
    while rows := bind.execute(sa.text(query), {'last_id': last_id}).mappings().all():
        values = [{'id': row['id'], 'key': key} for row in rows if (key := key_for(row))]
        if values:
            bind.execute(update, values)
        last_id = rows[-1]['id']


def upgrade():
    for table in ('moodle_activities', 'university_room_deadlines'):
        op.add_column(table, sa.Column('link_key', sa.String(64), nullable=True))
    bind = op.get_bind()
    backfill(bind, 'moodle_activities', '''
        SELECT id, url, kind FROM moodle_activities
        WHERE id > :last_id AND kind IN ('assignment', 'quiz') ORDER BY id LIMIT 500
    ''', lambda row: module_link_key(row['url'], row['kind']))
    backfill(bind, 'university_room_deadlines', '''
        SELECT mapping.id, deadline.description FROM university_room_deadlines AS mapping
        JOIN room_deadlines AS deadline ON deadline.id = mapping.deadline_id
        WHERE mapping.id > :last_id ORDER BY mapping.id LIMIT 500
    ''', lambda row: shared_link_key(row['description']))
    for table in ('moodle_activities', 'university_room_deadlines'):
        op.create_index(f'ix_{table}_link_key', table, ['link_key'])


def downgrade():
    for table in ('university_room_deadlines', 'moodle_activities'):
        op.drop_index(f'ix_{table}_link_key', table_name=table)
        op.drop_column(table, 'link_key')
