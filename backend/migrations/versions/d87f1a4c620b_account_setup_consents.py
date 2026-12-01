"""Record policy acknowledgements made during account setup."""
from alembic import op
import sqlalchemy as sa

revision = 'd87f1a4c620b'
down_revision = 'cd63eb9a1252'
branch_labels = None
depends_on = None


def upgrade():
    # Existing users have no invented consent timestamp; they keep their accounts.
    op.add_column('users', sa.Column('terms_accepted_at', sa.DateTime(), nullable=True))
    op.add_column('users', sa.Column('privacy_acknowledged_at', sa.DateTime(), nullable=True))
    op.add_column('users', sa.Column('policy_version', sa.String(24), nullable=True))


def downgrade():
    op.drop_column('users', 'policy_version')
    op.drop_column('users', 'privacy_acknowledged_at')
    op.drop_column('users', 'terms_accepted_at')
