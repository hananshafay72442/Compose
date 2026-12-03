import time
from datetime import datetime, timezone
from urllib.parse import unquote, urlencode, urlsplit

from authlib.integrations.base_client.errors import OAuthError
from authlib.integrations.flask_client import OAuth
from flask import current_app, jsonify, redirect, request, session
from joserfc.errors import JoseError
from requests.exceptions import RequestException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from . import auth_bp
from .services import start_user_session, is_support_admin
from ..extensions import db
from ..models import User

FLOW_TTL = 600
PASSWORD_SETTINGS = '/dashboard/settings'
oauth = OAuth()
oauth.register(
    name="google",
    server_metadata_url="https://accounts.google.com/.well-known/openid-configuration",
    client_kwargs={
        "scope": "openid email profile",
        "code_challenge_method": "S256",
        "default_timeout": 10,
    },
)


def google_enabled():
    from .load_test_mode import enabled as load_test_auth_enabled
    return not load_test_auth_enabled() and all(current_app.config.get(key) for key in (
        "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_REDIRECT_URI",
    ))


def safe_destination(value):
    if not value or len(value) > 1024 or "\\" in value or any(ord(char) < 32 for char in value):
        return "/dashboard"
    try:
        target = urlsplit(value)
    except ValueError:
        return "/dashboard"
    if value.startswith("//") or target.scheme or target.netloc:
        return "/dashboard"
    path = unquote(target.path)
    if "\\" in path or any(part in {".", ".."} for part in path.split("/")):
        return "/dashboard"
    if target.path == "/dashboard" or target.path.startswith("/dashboard/"):
        return target.geturl()
    return "/dashboard"


def private(response):
    response.headers["Cache-Control"] = "no-store"
    response.headers["Referrer-Policy"] = "no-referrer"
    return response


def finish(code, destination="/dashboard", linking=False):
    path = destination if linking else '/login'
    parameters = {"google": code}
    if not linking and destination != "/dashboard":
        parameters["next"] = destination
    return private(redirect(f"{path}?{urlencode(parameters)}"))


def begin(destination, user_id=None, *, purpose=None):
    client = oauth.google
    redirect_uri = current_app.config["GOOGLE_REDIRECT_URI"]
    authorization = client.create_authorization_url(redirect_uri, prompt="select_account")
    previous = session.get("google_flow")
    if previous:
        client.framework.clear_state_data(session, previous["state"])
    client.save_authorize_data(redirect_uri=redirect_uri, **authorization)
    session["google_flow"] = {
        "state": authorization["state"],
        "started_at": int(time.time()),
        "destination": destination,
        "user_id": user_id,
        "purpose": purpose or ('link' if user_id is not None else 'signin'),
    }
    return authorization["url"]


@auth_bp.get("/google/status")
def google_status():
    return private(jsonify(enabled=google_enabled()))


@auth_bp.get("/google/start")
def google_start():
    destination = safe_destination(request.args.get("next"))
    if session.get("user_id") is not None:
        user = db.session.get(User, session["user_id"])
        if user:
            return private(redirect("/admin" if is_support_admin(user) else destination))
        session.clear()
    if not google_enabled():
        return finish("unavailable", destination)
    try:
        return private(redirect(begin(destination)))
    except (OAuthError, RequestException, ValueError, RuntimeError):
        return finish("unavailable", destination)


@auth_bp.post("/google/link")
def google_link():
    user_id = session.get("user_id")
    user = db.session.get(User, user_id) if user_id is not None else None
    if user is None:
        return {"error": "Sign in to link your Google account."}, 401
    if user.google_sub is not None:
        return {"error": "Your Google account is already linked."}, 409
    if not google_enabled():
        return {"error": "Google sign-in is unavailable."}, 503
    try:
        return private(jsonify(url=begin("/admin/profile" if is_support_admin(user) else "/dashboard/profile", user.id)))
    except (OAuthError, RequestException, ValueError, RuntimeError):
        return {"error": "Google sign-in is unavailable. Try again later."}, 503


@auth_bp.get('/google/reauth')
def google_reauthenticate():
    from .services import session_user
    user = session_user()
    if user is None:
        return private(redirect(f'/login?next={PASSWORD_SETTINGS}'))
    if user.google_sub is None or not google_enabled():
        return finish('unavailable', PASSWORD_SETTINGS, linking=True)
    try:
        return private(redirect(begin(PASSWORD_SETTINGS, user.id, purpose='reauth')))
    except (OAuthError, RequestException, ValueError, RuntimeError):
        return finish('unavailable', PASSWORD_SETTINGS, linking=True)


def verified_google_email(claims):
    value = claims.get("email")
    if claims.get("email_verified") is not True or not isinstance(value, str):
        return None
    email = value.strip().lower()
    local, separator, domain = email.rpartition("@")
    if not separator or not local or "@" in local or not domain or len(email) > 254:
        return None
    # Google can confirm ownership of Gmail and Google Workspace addresses.
    hosted_domain = claims.get("hd")
    if domain == "gmail.com" or (isinstance(hosted_domain, str) and hosted_domain):
        return email
    return None


@auth_bp.get("/google/callback")
def google_callback():
    flow = session.get("google_flow")
    state = request.args.get("state")
    if not flow or not state or state != flow["state"]:
        return finish("expired")

    destination = flow["destination"]
    user_id = flow["user_id"]
    linking = user_id is not None
    reauthenticating = flow.get('purpose') == 'reauth'
    session.pop("google_flow")
    if not google_enabled():
        return finish("unavailable", destination, linking)

    if time.time() - flow["started_at"] > FLOW_TTL or session.get("user_id") != user_id:
        oauth.google.framework.clear_state_data(session, state)
        return finish("expired", destination, linking)
    if request.args.get("error"):
        oauth.google.framework.clear_state_data(session, state)
        code = "cancelled" if request.args["error"] == "access_denied" else "failed"
        return finish(code, destination, linking)
    try:
        token = oauth.google.authorize_access_token(leeway=30)
        claims = token.get("userinfo") if token.get("id_token") else None
    except (OAuthError, RequestException, JoseError, KeyError, TypeError, ValueError, RuntimeError):
        return finish("failed", destination, linking)

    subject = claims.get("sub") if claims else None
    if not isinstance(subject, str) or not subject or len(subject) > 255 or not subject.isascii():
        return finish("failed", destination, linking)
    linked_user = db.session.scalar(select(User).where(User.google_sub == subject))
    if linked_user and linked_user.google_sub != subject:
        return finish("failed", destination, linking)
    email = verified_google_email(claims)

    if reauthenticating:
        user = db.session.get(User, user_id)
        if user is None or user.google_sub != subject or linked_user is None or linked_user.id != user.id:
            return finish('different', PASSWORD_SETTINGS, linking=True)
        start_user_session(user)
        return private(redirect(PASSWORD_SETTINGS))
    if linking:
        user = db.session.get(User, user_id, with_for_update=True)
        if user is None or not email or user.email.lower() != email:
            return finish("different", destination, linking)
        if (linked_user and linked_user.id != user.id) or user.google_sub not in (None, subject):
            return finish("already_linked", destination, linking)
        user.google_sub = subject
        if user.email_verified_at is None:
            user.email_verified_at = datetime.now(timezone.utc).replace(tzinfo=None)
    elif linked_user:
        user = linked_user
    else:
        if not email:
            return finish("unverified", destination)
        if db.session.scalar(select(User.id).where(User.email == email)) is not None:
            return finish("existing", destination)
        name = claims.get("name")
        name = name.strip() if isinstance(name, str) else ""
        # Keep a short-lived, signed signup proof. No account or login session
        # exists until the user confirms their name and policy acknowledgements.
        session.clear()
        session['pending_google_signup'] = {
            'email': email, 'subject': subject, 'name': name[:100],
            'started': int(time.time()), 'destination': destination,
        }
        return private(redirect('/complete-account'))

    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return finish("failed", destination, linking)
    if linking:
        return finish("linked", destination, linking)
    start_user_session(user)
    return private(redirect('/admin' if is_support_admin(user) else destination))
