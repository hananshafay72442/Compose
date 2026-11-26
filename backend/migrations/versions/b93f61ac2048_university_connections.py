"""University providers and room course sharing."""
from alembic import op
import sqlalchemy as sa
revision='b93f61ac2048'
down_revision='a82e5d1c0937'
branch_labels=None
depends_on=None

def upgrade():
    op.add_column('moodle_connections',sa.Column('provider',sa.String(20),nullable=False,server_default='moellim'))
    op.add_column('moodle_connections',sa.Column('site_url',sa.String(500)))
    op.create_table('university_room_links',sa.Column('id',sa.Integer,primary_key=True),sa.Column('user_id',sa.Integer,sa.ForeignKey('users.id'),nullable=False,index=True),sa.Column('room_id',sa.Integer,sa.ForeignKey('rooms.id',ondelete='CASCADE'),nullable=False,unique=True),sa.Column('course',sa.String(250),nullable=False))
    op.create_table('university_room_deadlines',sa.Column('id',sa.Integer,primary_key=True),sa.Column('room_id',sa.Integer,sa.ForeignKey('rooms.id',ondelete='CASCADE'),nullable=False),sa.Column('source_key',sa.String(100),nullable=False),sa.Column('deadline_id',sa.Integer,sa.ForeignKey('room_deadlines.id',ondelete='CASCADE'),nullable=False),sa.UniqueConstraint('room_id','source_key',name='uq_university_room_deadline'))

def downgrade():
    op.drop_table('university_room_deadlines')
    op.drop_table('university_room_links')
    op.drop_column('moodle_connections','site_url')
    op.drop_column('moodle_connections','provider')
