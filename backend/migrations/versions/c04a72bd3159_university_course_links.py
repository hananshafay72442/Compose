"""Multiple courses per room and canonical university activity identities."""
import hashlib
from alembic import op
import sqlalchemy as sa
from flask import current_app
revision='c04a72bd3159'
down_revision='b93f61ac2048'
branch_labels=None
depends_on=None

def upgrade():
    bind=op.get_bind()
    naming={'uq':'uq_%(table_name)s_%(column_0_name)s'}
    constraint=next(c for c in sa.inspect(bind).get_unique_constraints('university_room_links') if c['column_names']==['room_id'])
    with op.batch_alter_table('university_room_links',naming_convention=naming) as batch:
        batch.create_unique_constraint('uq_university_room_course',['room_id','user_id','course'])
        batch.drop_constraint(constraint['name'] or 'uq_university_room_links_room_id',type_='unique')
    op.add_column('moodle_activities',sa.Column('origin_key',sa.String(64),nullable=True))
    op.create_index('ix_moodle_activities_origin_key','moodle_activities',['origin_key'])
    rows=bind.execute(sa.text('SELECT a.id,a.source_key,c.provider,c.site_url FROM moodle_activities a JOIN moodle_connections c ON a.user_id=c.user_id')).mappings().all()
    default=current_app.config.get('MOODLE_URL','https://moellim.riphah.edu.pk').rstrip('/')
    for row in rows:
        key=hashlib.sha256(f"{row['provider']}:{row['site_url'] or default}:{row['source_key']}".encode()).hexdigest()
        bind.execute(sa.text('UPDATE moodle_activities SET origin_key=:key WHERE id=:id'),{'key':key,'id':row['id']})

def downgrade():
    bind=op.get_bind()
    rows=bind.execute(sa.text('SELECT id,room_id FROM university_room_links ORDER BY id')).all()
    seen=set()
    for ident,room in rows:
        if room in seen:bind.execute(sa.text('DELETE FROM university_room_links WHERE id=:id'),{'id':ident})
        seen.add(room)
    with op.batch_alter_table('university_room_links') as batch:
        batch.create_unique_constraint('uq_university_room_links_room_id',['room_id'])
        batch.drop_constraint('uq_university_room_course',type_='unique')
    op.drop_index('ix_moodle_activities_origin_key',table_name='moodle_activities')
    op.drop_column('moodle_activities','origin_key')
