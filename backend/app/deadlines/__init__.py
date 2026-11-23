from flask import Blueprint

deadlines_bp = Blueprint('deadlines', __name__, url_prefix='/api/rooms/<int:room_id>/deadlines')

from . import routes
