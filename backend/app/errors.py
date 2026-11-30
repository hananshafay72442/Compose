from flask_wtf.csrf import CSRFError
from flask import request

def register_error_handlers(app):
    @app.errorhandler(CSRFError)
    def handle_csrf_error(error):
        return {
            "error": "Your form session expired. Please try again.",
            "code": "csrf_error",
        }, 400

    @app.errorhandler(500)
    def unexpected_error(error):
        from .extensions import db
        db.session.rollback()
        # Flask logs the original exception; no exception detail is sent to clients.
        if request.path.startswith('/api/'):
            return {'error': 'Something went wrong. Please try again.', 'code': 'server_error'}, 500
        return 'Service temporarily unavailable. Please try again.', 500
