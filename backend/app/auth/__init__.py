from flask import Blueprint

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth",)

from . import email_verification, google, routes, password_reset, onboarding
