"""Give university rooms a default semester with optional personal overrides."""
from alembic import op
import sqlalchemy as sa

revision = 'c51ab4fc190c'
down_revision = '4d6b5d01c8ae'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('room_gpa', sa.Column('current_semester', sa.Integer(), nullable=False, server_default='1'))
    with op.batch_alter_table('member_gpa') as batch:
        batch.alter_column('current_semester', existing_type=sa.Integer(), nullable=True, server_default=None)
    # Semester 1 used to be written for every member, even without a selection.
    op.execute('UPDATE member_gpa SET current_semester = NULL WHERE current_semester = 1')


def downgrade():
    op.execute('UPDATE member_gpa SET current_semester = COALESCE('
               '(SELECT current_semester FROM room_gpa WHERE room_gpa.room_id = member_gpa.room_id), 1) '
               'WHERE current_semester IS NULL')
    with op.batch_alter_table('member_gpa') as batch:
        batch.alter_column('current_semester', existing_type=sa.Integer(), nullable=False, server_default='1')
    with op.batch_alter_table('room_gpa') as batch:
        batch.drop_column('current_semester')
