"""Indexes for hot room, library, notification and contribution queries."""
from alembic import op
revision='4cf1ad728e60'
down_revision='c934bda802f1'
branch_labels=None
depends_on=None
INDEXES=[
 ('ix_documents_room_updated','room_documents',['room_id','updated_at','id']),
 ('ix_contributions_room_created','contributions',['room_id','created_at','id']),
 ('ix_contributions_member_kind_date','contributions',['room_id','user_id','kind','created_at']),
 ('ix_resources_room_folder_status','room_resources',['room_id','folder_id','status','pinned','id']),
 ('ix_messages_room_review_group','room_messages',['room_id','review_status','deleted_at','group_id','id']),
 ('ix_room_alert_user_due_key','room_alerts',['user_id','event_key','room_id']),
 ('ix_deadline_due_completed','room_deadlines',['due_at','completed_at']),
]
def upgrade():
    for name,table,columns in INDEXES: op.create_index(name,table,columns)
def downgrade():
    for name,table,_ in reversed(INDEXES): op.drop_index(name,table_name=table)
