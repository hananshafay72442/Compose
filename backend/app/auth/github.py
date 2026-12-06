from secrets import compare_digest
from time import time

from authlib.integrations.base_client.errors import OAuthError
from flask import current_app, redirect, request, session
from requests import RequestException
from sqlalchemy.exc import IntegrityError

from . import auth_bp
from .google import FLOW_TTL, oauth, private
from .services import recently_authenticated, session_user
from ..extensions import db
from ..models import User

oauth.register(
    name="github",
    authorize_url="https://github.com/login/oauth/authorize",
    access_token_url="https://github.com/login/oauth/access_token",
    api_base_url="https://api.github.com/",
    client_kwargs={"code_challenge_method": "S256", "default_timeout": 10},
)


def enabled():
    return all(current_app.config.get(key) for key in (
        "GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET", "GITHUB_REDIRECT_URI",
    ))


@auth_bp.get("/github/status")
def github_status():
    return {"enabled": enabled()}, 200, {"Cache-Control": "no-store"}


@auth_bp.post("/github/link")
def github_link():
    user = session_user()
    if user is None:
        return {"error": "Sign in to connect your GitHub account."}, 401
    if not enabled():
        return {"error": "GitHub linking is unavailable."}, 503
    client = oauth.github
    previous = session.pop("github_flow", None)
    if previous:
        client.framework.clear_state_data(session, previous["state"])
    try:
        uri = current_app.config["GITHUB_REDIRECT_URI"]
        authorization = client.create_authorization_url(uri, scope="")
        client.save_authorize_data(redirect_uri=uri, **authorization)
        session["github_flow"] = {"state": authorization["state"], "user": user.id, "started": int(time())}
        return {"url": authorization["url"]}, 200, {"Cache-Control": "no-store"}
    except (OAuthError, RequestException, ValueError, RuntimeError):
        return {"error": "Could not start GitHub linking."}, 503


def finish(result):
    return private(redirect("/dashboard/profile?github=" + result))


@auth_bp.get("/github/callback")
def github_callback():
    user = session_user()
    flow = session.get("github_flow")
    state = request.args.get("state", "")
    if not user or not flow or not state.isascii() or not compare_digest(flow["state"], state):
        return finish("expired")
    session.pop("github_flow", None)
    if not enabled() or user.id != flow["user"] or not 0 <= time() - flow["started"] <= FLOW_TTL:
        return finish("expired")
    try:
        client = oauth.github
        token = client.authorize_access_token()
        response = client.get("user", token=token)
        response.raise_for_status()
        data = response.json()
    except (OAuthError, RequestException, KeyError, ValueError, TypeError, RuntimeError):
        return finish("failed")
    github_id, login = (data.get("id"), data.get("login")) if isinstance(data, dict) else (None, None)
    if (type(github_id) is not int or not 0 < github_id < 2**63
            or not isinstance(login, str) or not 1 <= len(login) <= 39
            or not login.isascii() or not login.replace("-", "").isalnum()):
        return finish("failed")

    user = db.session.get(User, user.id, populate_existing=True, with_for_update=True)
    if user is None or user.session_version != session.get("version", 0):
        return finish("expired")
    if user.github_id is not None and user.github_id != github_id:
        return finish("conflict")
    user.github_id, user.github_login = github_id, login
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return finish("conflict")
    return finish("linked")


@auth_bp.delete("/github/link")
def github_unlink():
    user = session_user()
    if user is None or not recently_authenticated():
        return {"error": "Sign in again to disconnect your GitHub account."}, 403
    user = db.session.get(User,user.id,with_for_update=True,populate_existing=True)
    if not user or user.session_version!=session.get('version',0):
        return {'error':'Sign in again.'},403
    user.github_id = user.github_login = user.github_app_authorization = None
    session.pop('github_app_selection',None)
    flow=session.pop('github_app_flow',None)
    if flow: oauth.github_app.framework.clear_state_data(session,flow['state'])
    db.session.commit()
    return {"ok": True}
