"""Empty, disposable database for worker memory comparisons; no external integrations."""
import tempfile
from pathlib import Path
from app import create_app
from app.extensions import db
directory=Path(tempfile.mkdtemp(prefix='compose-worker-memory-'))
class Config:
    SECRET_KEY='isolated-worker-fixture'
    SQLALCHEMY_DATABASE_URI='sqlite:///'+str(directory/'worker.db')
    SQLALCHEMY_TRACK_MODIFICATIONS=False
    PUBLIC_APP_URL='http://127.0.0.1'
app=create_app(Config)
with app.app_context():db.create_all()
