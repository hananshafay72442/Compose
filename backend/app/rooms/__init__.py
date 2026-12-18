from flask import Blueprint

rooms_bp = Blueprint("rooms", __name__, url_prefix="/api/room")

from . import routes, workspace_routes, moderation, tasks

from . import library, search, global_search, library_operations

from . import deletion, documents, pulse, github_app

from . import whiteboards, member_access

from ..whiteboard import assistant
