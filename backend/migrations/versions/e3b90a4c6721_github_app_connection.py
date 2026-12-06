"""Store optional GitHub App installation/repository bindings."""
from alembic import op
import sqlalchemy as sa

revision = 'e3b90a4c6721'
down_revision = 'c80f37d961ab'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('pulse_settings', sa.Column('github_installation_id', sa.BigInteger(), nullable=True))
    op.add_column('pulse_settings', sa.Column('github_repository_id', sa.BigInteger(), nullable=True))
    op.create_index('ix_pulse_github_app_repo', 'pulse_settings', ['github_installation_id', 'github_repository_id'])


def downgrade():
    op.drop_index('ix_pulse_github_app_repo', table_name='pulse_settings')
    op.drop_column('pulse_settings', 'github_repository_id')
    op.drop_column('pulse_settings', 'github_installation_id')
