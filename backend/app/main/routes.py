from . import main_bp
from ..extensions import db
from ..models import User

@main_bp.get("/api/health")
def health():
    return {"status": "ok"}

@main_bp.get("/api/users")
def get_users():
    users = db.session.execute(db.select(User)).scalar().all()
    return {
        "users": [
            {"id": user.id, "name": user.name}
            for user in users
        ]
    }