"""Shared documents and attributable contribution records."""
from alembic import op
import sqlalchemy as sa
revision='ce621dc7805a'
down_revision='ab72e1c930f4'
branch_labels=None
depends_on=None

def col(name,kind,nullable=False,**kw): return sa.Column(name,kind,nullable=nullable,**kw)
def fk(name,table,nullable=False,primary=False):
    return sa.Column(name,sa.Integer(),sa.ForeignKey(table+'.id',ondelete='SET NULL' if nullable else 'CASCADE'),nullable=nullable,primary_key=primary)
def pk(): return sa.Column('id',sa.Integer(),primary_key=True)
def upgrade():
    op.create_table('room_documents',pk(),fk('room_id','rooms'),fk('author_id','users',True),
        col('title',sa.String(150)),col('topic',sa.String(100)),col('blocks',sa.JSON()),col('search_text',sa.Text()),
        col('revision',sa.Integer()),col('created_at',sa.DateTime()),col('updated_at',sa.DateTime()))
    op.create_index('ix_room_documents_room_id','room_documents',['room_id'])
    op.create_table('document_checkpoints',pk(),fk('document_id','room_documents'),fk('author_id','users',True),
        col('name',sa.String(100)),col('title',sa.String(150)),col('topic',sa.String(100)),col('blocks',sa.JSON()),col('created_at',sa.DateTime()))
    op.create_index('ix_document_checkpoints_document_id','document_checkpoints',['document_id'])
    op.create_table('document_comments',pk(),fk('document_id','room_documents'),fk('author_id','users',True),
        sa.Column('parent_id',sa.Integer(),sa.ForeignKey('document_comments.id',ondelete='CASCADE')),
        col('block_id',sa.String(36)),col('quote',sa.String(500)),col('body',sa.Text()),col('resolved',sa.Boolean()),col('created_at',sa.DateTime()))
    op.create_index('ix_document_comments_document_id','document_comments',['document_id'])
    op.create_table('document_presence',fk('document_id','room_documents',primary=True),fk('user_id','users',primary=True),col('seen_at',sa.DateTime()))
    op.create_table('contributions',pk(),fk('room_id','rooms'),fk('user_id','users',True),
        col('credit_key',sa.String(150)),col('kind',sa.String(20)),col('source_id',sa.Integer(),True),
        col('title',sa.String(150)),col('external_url',sa.String(300),True),col('created_at',sa.DateTime()),
        sa.UniqueConstraint('room_id','credit_key',name='uq_room_contribution_key'))
    op.create_index('ix_contributions_room_id','contributions',['room_id'])
    op.create_table('pulse_settings',fk('room_id','rooms',primary=True),col('timezone',sa.String(64)),
        col('repository',sa.String(200),True),col('webhook_secret',sa.String(64),True))

def downgrade():
    for table in ('pulse_settings','contributions','document_presence','document_comments','document_checkpoints','room_documents'):
        op.drop_table(table)
