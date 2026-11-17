from flask import Flask
from .extensions import db, csrf, migrate, socketio

def create_app(config_class=None):
    app = Flask(__name__)

    if config_class is None:
        from .config import Config
        config_class = Config
    app.config.from_object(config_class)
    app.config.from_prefixed_env()

    db.init_app(app)
    csrf.init_app(app)
    migrate.init_app(app, db)
    socketio.init_app(app)

    from . import models

    from .auth import auth_bp
    app.register_blueprint(auth_bp)

    from .rooms import rooms_bp
    app.register_blueprint(rooms_bp)

    from .messaging import messaging_bp
    app.register_blueprint(messaging_bp)
    from .messaging.events import register_socket_events
    register_socket_events()

    from .errors import register_error_handlers
    register_error_handlers(app)

    return app
