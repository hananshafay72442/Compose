from flask import Blueprint

messaging_bp = Blueprint("messaging", __name__, url_prefix="/api")


from . import routes, scheduled, sharing
