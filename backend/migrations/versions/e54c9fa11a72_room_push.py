"""Durable room notification push jobs."""
from alembic import op
import sqlalchemy as sa
revision='e54c9fa11a72'
down_revision='ce621dc7805a'
branch_labels=None
depends_on=None
def upgrade():
    op.create_table('room_push_deliveries',
        sa.Column('id',sa.Integer(),primary_key=True),
        sa.Column('alert_id',sa.Integer(),sa.ForeignKey('room_alerts.id',ondelete='CASCADE'),nullable=False),
        sa.Column('subscription_id',sa.Integer(),sa.ForeignKey('push_subscriptions.id',ondelete='CASCADE'),nullable=False),
        sa.Column('attempts',sa.Integer(),nullable=False),
        sa.Column('available_at',sa.DateTime(),nullable=False),
        sa.Column('sent_at',sa.DateTime()),
        sa.UniqueConstraint('alert_id','subscription_id',name='uq_room_push_delivery'))
    for field in ('alert_id','subscription_id','available_at'):
        op.create_index('ix_room_push_deliveries_'+field,'room_push_deliveries',[field])
def downgrade():
    op.drop_table('room_push_deliveries')
