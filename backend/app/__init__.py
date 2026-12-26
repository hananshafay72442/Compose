from datetime import timedelta

from flask import Flask, request, session
from .extensions import db, csrf, migrate, socketio


def create_app(config_class=None):
    app = Flask(__name__)
    app.config.update(
        PERMANENT_SESSION_LIFETIME=timedelta(days=14),
        SESSION_REFRESH_EACH_REQUEST=True,
    )

    if config_class is None:
        from .config import Config
        config_class = Config
    app.config.from_object(config_class)
    app.config.from_prefixed_env()

    from .auth_limits import install_body_limits, install as install_auth_limits
    install_body_limits(app)
    from .file_cache import FileCache
    app.extensions['upload_cache'] = FileCache()
    db.init_app(app)
    csrf.init_app(app)
    install_auth_limits(app)
    migrate.init_app(app, db)
    socketio.init_app(app)

    from . import models

    from .auth import auth_bp
    from .auth.google import oauth
    from .auth import github
    from .auth.services import session_user
    oauth.init_app(app)
    app.register_blueprint(auth_bp)

    @app.before_request
    def validate_session_version():
        if session.get("user_id"):
            # Keep a strong reference in this request only. SQLAlchemy's identity
            # map can otherwise discard the user and repeat the same SELECT.
            request.session_user = session_user()
            if request.session_user is None:
                session.clear()

    from .performance_limits import install as install_performance_limits
    install_performance_limits(app)

    from .rooms import rooms_bp
    from .rooms.meetings import register_meeting_events
    app.register_blueprint(rooms_bp)

    from .messaging import messaging_bp
    app.register_blueprint(messaging_bp)
    from .messaging.events import register_socket_events
    register_socket_events()

    from .video_workbench import video_bp
    app.register_blueprint(video_bp)
    for key, value in {"MAX_PAGE_SIZE": 500, "MAX_AUTHOR_LENGTH": 80, "MAX_TITLE_LENGTH": 200, "MAX_NOTE_LENGTH": 10000}.items():
        app.config.setdefault(key, value)
    from .whiteboard.events import register_board_events
    register_board_events()

    register_meeting_events()

    from .account import account_bp
    from .events import events_bp
    from .notifications import notifications_bp, register_commands
    for blueprint in (account_bp, events_bp, notifications_bp):
        app.register_blueprint(blueprint)
    register_commands(app)

    from .errors import register_error_handlers
    register_error_handlers(app)

    from .announcements.routes import announcement_bp
    app.register_blueprint(announcement_bp)

    from .deadlines import deadlines_bp
    app.register_blueprint(deadlines_bp)

    from .dashboard import dashboard_bp
    app.register_blueprint(dashboard_bp)

    from .calendar_feed import calendar_bp
    app.register_blueprint(calendar_bp)
    from .github_hooks import hooks_bp
    app.register_blueprint(hooks_bp)
    from .github_app import github_app_bp
    app.register_blueprint(github_app_bp)
    from .collaboration_api import collaboration_bp
    app.register_blueprint(collaboration_bp)

    from .visual_board import visual_board_bp
    app.register_blueprint(visual_board_bp)

    from .moellim import moellim_bp, register_commands as register_moellim_commands
    from .moellim import sharing  # Register university course-sharing routes.
    app.register_blueprint(moellim_bp)
    register_moellim_commands(app)
    from .background_workers import register_commands as register_background_commands
    register_background_commands(app)

    from .support import support_bp, register_commands as register_support_commands
    app.register_blueprint(support_bp)
    register_support_commands(app)

    from .readiness import register as register_readiness
    register_readiness(app)

    return app

