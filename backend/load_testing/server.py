"""Disposable local-only database and authentic Flask HTTP application."""
import os
import tempfile
from pathlib import Path
from datetime import timedelta
from app import create_app
from app.extensions import db
from app.models import User,Room,RoomMember,RoomGroup,RoomTask,RoomDocument
from app.models.messaging import utc_now
from app.auth.services import hash_password

# Refuse inherited environment overrides so this cannot touch production data.
if any(key.startswith('FLASK_') for key in os.environ):
    raise RuntimeError('Run this fixture without FLASK_ environment overrides.')
directory=Path(tempfile.mkdtemp(prefix='compose-load-'))
class Config:
    SECRET_KEY='local-disposable-benchmark-key'
    SQLALCHEMY_DATABASE_URI='sqlite:///'+str(directory/'load.db')
    SQLALCHEMY_TRACK_MODIFICATIONS=False
    SQLALCHEMY_ENGINE_OPTIONS={'pool_size':5,'max_overflow':3,'pool_timeout':10}
    COLLAB_INTERNAL_SECRET='isolated-ci-document-test-secret-not-production'
    LOAD_TEST_AUTH=True
    PERFORMANCE_LIMITS_ENABLED=True
    PUBLIC_APP_URL='http://127.0.0.1:5099'
    MESSAGING_UPLOAD_DIR=str(directory/'uploads')
app=create_app(Config)
with app.app_context():
    db.create_all()
    password=hash_password('compose-local-test-password')
    users=[User(name=f'Load test {i}',email=f'loadtest-{i}@example.com',password_hash=password) for i in range(27)]
    db.session.add_all(users);db.session.flush()
    room=Room(token='123456',room_name='Load test room',owner_id=users[0].id,preset='project',whiteboard_enabled=True)
    db.session.add(room);db.session.flush()
    db.session.add_all(RoomMember(room_id=room.id,user_id=user.id,role='owner' if i==0 else 'member') for i,user in enumerate(users))
    db.session.add(RoomGroup(room_id=room.id,name='General'))
    now=utc_now()
    db.session.add_all(RoomTask(room_id=room.id,creator_id=users[0].id,assignee_id=users[i%27].id,title=f'Project task {i}',description='Synthetic testing data',status='todo',priority='medium',category='task',checklist=[],due_at=now+timedelta(days=i%7+1)) for i in range(100))
    db.session.add_all(RoomDocument(room_id=room.id,author_id=users[0].id,title=f'Project document {i}',topic='Research',blocks=[],search_text='Project synthetic research',revision=1) for i in range(100))
    db.session.commit()
@app.get('/benchmark-health')
def ready():return {'status':'ok'}
