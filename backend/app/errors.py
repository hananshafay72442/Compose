from flask_wtf.csrf import CSRFError

def register_error_handlers(app):
    @app.errorhandler(CSRFError)
    def handle_csrf_error(error):
        return {
            "error": "Your form session expired. Please try again.",
            "code": "csrf_error",
        }, 400