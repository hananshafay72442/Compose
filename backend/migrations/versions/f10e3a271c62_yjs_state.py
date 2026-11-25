"""Persist canonical Yjs document updates."""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import mysql
revision='f10e3a271c62'
down_revision='e54c9fa11a72'
branch_labels=None
depends_on=None
def upgrade():
    op.add_column('room_documents',sa.Column('y_state',sa.LargeBinary().with_variant(mysql.MEDIUMBLOB(),'mysql'),nullable=True))
def downgrade():
    op.drop_column('room_documents','y_state')
