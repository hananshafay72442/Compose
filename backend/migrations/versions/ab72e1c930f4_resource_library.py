"""Room resources, folders, bookmarks and durable file chunks."""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import mysql
revision = 'ab72e1c930f4'
down_revision = '9d73a0b4c2e1'
branch_labels = None
depends_on = None

def upgrade():
    op.create_table('resource_folders',
        sa.Column('id',sa.Integer(),primary_key=True),
        sa.Column('room_id',sa.Integer(),sa.ForeignKey('rooms.id',ondelete='CASCADE'),nullable=False),
        sa.Column('name',sa.String(100),nullable=False),
        sa.Column('description',sa.Text(),nullable=False),
        sa.UniqueConstraint('room_id','name',name='uq_resource_folder'))
    op.create_index('ix_resource_folders_room_id','resource_folders',['room_id'])
    op.create_table('room_resources',
        sa.Column('id',sa.Integer(),primary_key=True),
        sa.Column('room_id',sa.Integer(),sa.ForeignKey('rooms.id',ondelete='CASCADE'),nullable=False),
        sa.Column('author_id',sa.Integer(),sa.ForeignKey('users.id',ondelete='SET NULL')),
        sa.Column('folder_id',sa.Integer(),sa.ForeignKey('resource_folders.id',ondelete='SET NULL')),
        sa.Column('title',sa.String(150),nullable=False),
        sa.Column('description',sa.Text(),nullable=False),
        sa.Column('kind',sa.String(12),nullable=False),
        sa.Column('content',sa.Text(),nullable=False),
        sa.Column('tags',sa.JSON(),nullable=False),
        sa.Column('version',sa.String(40),nullable=False),
        sa.Column('pinned',sa.Boolean(),nullable=False),
        sa.Column('status',sa.String(12),nullable=False),
        sa.Column('reason',sa.String(500)),
        sa.Column('source',sa.JSON()),
        sa.Column('file_name',sa.String(255)),
        sa.Column('mime_type',sa.String(127)),
        sa.Column('size_bytes',sa.Integer(),nullable=False),
        sa.Column('created_at',sa.DateTime(),nullable=False),
        sa.Column('updated_at',sa.DateTime(),nullable=False))
    op.create_index('ix_room_resources_room_id','room_resources',['room_id'])
    op.create_table('resource_chunks',
        sa.Column('resource_id',sa.Integer(),sa.ForeignKey('room_resources.id',ondelete='CASCADE'),primary_key=True),
        sa.Column('number',sa.Integer(),primary_key=True),
        sa.Column('data',sa.LargeBinary().with_variant(mysql.MEDIUMBLOB(),'mysql'),nullable=False))
    op.create_table('resource_bookmarks',
        sa.Column('resource_id',sa.Integer(),sa.ForeignKey('room_resources.id',ondelete='CASCADE'),primary_key=True),
        sa.Column('user_id',sa.Integer(),sa.ForeignKey('users.id',ondelete='CASCADE'),primary_key=True))

def downgrade():
    for name in ('resource_bookmarks','resource_chunks','room_resources','resource_folders'):
        op.drop_table(name)
