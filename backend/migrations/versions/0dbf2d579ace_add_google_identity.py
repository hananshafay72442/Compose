"""Add Google identity and verified email timestamp to users."""
from alembic import op
import sqlalchemy as sa

revision = '0dbf2d579ace'
down_revision = '74ac25e81c16'
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table('users') as batch:
        batch.add_column(sa.Column('google_sub', sa.String(255), nullable=True))
        batch.add_column(sa.Column('email_verified_at', sa.DateTime(), nullable=True))
        batch.alter_column('password_hash', existing_type=sa.String(255), nullable=True)
        batch.create_unique_constraint('uq_users_google_sub', ['google_sub'])


def downgrade():
    users = sa.table('users', sa.column('password_hash'))
    if op.get_bind().execute(sa.select(1).select_from(users).where(users.c.password_hash.is_(None)).limit(1)).first():
        raise RuntimeError('Cannot remove Google sign-in while users depend on it to access their accounts.')
    with op.batch_alter_table('users') as batch:
        batch.drop_constraint('uq_users_google_sub', type_='unique')
        batch.alter_column('password_hash', existing_type=sa.String(255), nullable=False)
        batch.drop_column('email_verified_at')
        batch.drop_column('google_sub')
