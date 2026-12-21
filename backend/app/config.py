from dotenv import load_dotenv
from sqlalchemy.engine import URL
import os
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent
load_dotenv(PROJECT_ROOT / ".env")

ca_path = os.environ.get("DB_CA_PATH")

connect_args = {
    "ssl_verify_cert":True,
    "ssl_verify_identity":True,
}

if ca_path:
    path = Path(ca_path)

    if not path.is_absolute():
        path = PROJECT_ROOT / path

    connect_args["ssl_ca"] = str(path)

connect_args = {}

# Enable certificate verification for remote databases.
if os.getenv("DB_HOST") not in ("localhost", "127.0.0.1", "::1"):
    connect_args = {
        "ssl_verify_cert": True,
        "ssl_verify_identity": True,
    }

    ca_path = os.getenv("DB_CA_PATH")

    if ca_path:
        path = Path(ca_path)

        if not path.is_absolute():
            path = PROJECT_ROOT / path

        connect_args["ssl_ca"] = str(path)

class Config:
    REMINDER_WORKER_ACTIVE = os.getenv('COMPOSE_REMINDER_WORKER_ACTIVE') == 'true'
    MOODLE_URL = os.getenv('MOODLE_URL', 'https://moellim.riphah.edu.pk')
    MOODLE_TOKEN_KEY = os.getenv('MOODLE_TOKEN_KEY', '')
    MOODLE_SERVICE = os.getenv('MOODLE_SERVICE', 'moodle_mobile_app')
    SECRET_KEY = os.environ["SECRET_KEY"]

    SQLALCHEMY_DATABASE_URI = URL.create(
        drivername = "mysql+pymysql",
        username   = os.environ["DB_USER"],
        password   = os.environ["DB_PASSWORD"],
        host       = os.environ["DB_HOST"],
        port       = int(os.getenv("DB_PORT", "4000")),
        database   = os.environ["DB_NAME"],
    )
    SQLALCHEMY_ENGINE_OPTIONS = {
        "connect_args": connect_args,
        "pool_pre_ping": True,
        "pool_size": 5,
        "max_overflow": 3,
        "pool_timeout": 10,
        "pool_recycle": 300,
    }
    SQLALCHEMY_TRACK_MODIFICATIONS = False

    SESSION_COOKIE_SECURE = bool(os.getenv("RAILWAY_ENVIRONMENT_ID")) or os.getenv("RENDER") == "true" or os.getenv("PUBLIC_APP_URL", "").startswith("https://")
    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = "Lax"
    PUBLIC_APP_URL = (os.getenv("PUBLIC_APP_URL") or os.getenv("RENDER_EXTERNAL_URL") or "http://localhost:5173").rstrip("/")
    VERIFICATION_IMAGE_ORIGIN = (os.getenv("RENDER_EXTERNAL_URL") or PUBLIC_APP_URL).rstrip("/")
    GMAIL_CLIENT_ID = os.getenv("GMAIL_CLIENT_ID", "")
    GMAIL_CLIENT_SECRET = os.getenv("GMAIL_CLIENT_SECRET", "")
    GMAIL_REFRESH_TOKEN = os.getenv("GMAIL_REFRESH_TOKEN", "")
    GMAIL_SENDER_EMAIL = os.getenv("GMAIL_SENDER_EMAIL", "")
    SUPPORT_ADMIN_EMAILS = os.getenv("SUPPORT_ADMIN_EMAILS", "trilogicode@gmail.com")
    MEETING_STUN_URL = os.getenv("MEETING_STUN_URL", "")
    MEETING_TURN_URLS = os.getenv("MEETING_TURN_URLS", "")
    MEETING_TURN_SECRET = os.getenv("MEETING_TURN_SECRET", "")
    MEETING_CLOUDFLARE_TURN_KEY_ID = os.getenv("MEETING_CLOUDFLARE_TURN_KEY_ID", "")
    MEETING_CLOUDFLARE_TURN_KEY_SECRET = os.getenv("MEETING_CLOUDFLARE_TURN_KEY_SECRET", "")
    MEETING_METERED_TURN_DOMAIN = os.getenv("MEETING_METERED_TURN_DOMAIN", "")
    MEETING_METERED_TURN_API_KEY = os.getenv("MEETING_METERED_TURN_API_KEY", "")
    TURNSTILE_ENABLED = os.getenv("TURNSTILE_ENABLED", "").lower() in ("true", "1", "yes")
    TURNSTILE_SITE_KEY = os.getenv("TURNSTILE_SITE_KEY", "")
    TURNSTILE_SECRET_KEY = os.getenv("TURNSTILE_SECRET_KEY", "")
    RESEND_API_KEY = os.getenv("RESEND_API_KEY", "")
    RESEND_FROM_EMAIL = os.getenv("RESEND_FROM_EMAIL", "support@createcompose.com")
    RESEND_AUTH_FROM_EMAIL = os.getenv("RESEND_AUTH_FROM_EMAIL", "accounts@createcompose.com")
    GOOGLE_CLIENT_ID = os.getenv("GOOGLE_CLIENT_ID", "")
    GOOGLE_CLIENT_SECRET = os.getenv("GOOGLE_CLIENT_SECRET", "")
    GITHUB_CLIENT_ID = os.getenv("GITHUB_CLIENT_ID", "")
    GITHUB_CLIENT_SECRET = os.getenv("GITHUB_CLIENT_SECRET", "")
    GITHUB_REDIRECT_URI = os.getenv("GITHUB_REDIRECT_URI") or (
        (os.getenv("RENDER_EXTERNAL_URL") or "http://localhost:5173").rstrip("/")
        + "/api/auth/github/callback"
    )
    GOOGLE_REDIRECT_URI = os.getenv("GOOGLE_REDIRECT_URI") or (
        (os.getenv("RENDER_EXTERNAL_URL") or "http://localhost:5173").rstrip("/")
        + "/api/auth/google/callback"
    )
    VAPID_PUBLIC_KEY = os.getenv('VAPID_PUBLIC_KEY', '')
    VAPID_PRIVATE_KEY = os.getenv('VAPID_PRIVATE_KEY', '')
    VAPID_SUBJECT = os.getenv('VAPID_SUBJECT', '')


    GITHUB_COMMIT_READ_TOKEN = os.getenv('GITHUB_COMMIT_READ_TOKEN', '')

    COLLAB_INTERNAL_SECRET = os.getenv('COLLAB_INTERNAL_SECRET','')

    # Separate GitHub App credentials; never replace existing identity OAuth credentials.
    GITHUB_APP_ID = os.getenv('GITHUB_APP_ID','')
    GITHUB_APP_SLUG = os.getenv('GITHUB_APP_SLUG','')
    GITHUB_APP_CLIENT_ID = os.getenv('GITHUB_APP_CLIENT_ID','')
    GITHUB_APP_CLIENT_SECRET = os.getenv('GITHUB_APP_CLIENT_SECRET','')
    GITHUB_APP_PRIVATE_KEY = os.getenv('GITHUB_APP_PRIVATE_KEY','')
    GITHUB_APP_WEBHOOK_SECRET = os.getenv('GITHUB_APP_WEBHOOK_SECRET','')
    GITHUB_APP_REDIRECT_URI = os.getenv('GITHUB_APP_REDIRECT_URI') or PUBLIC_APP_URL + '/api/github-app/callback'
