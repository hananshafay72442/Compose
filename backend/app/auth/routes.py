from flask import jsonify, request, session, current_app
from .load_test_mode import enabled as load_test_auth_enabled, is_test_email
from flask_wtf.csrf import generate_csrf
from .email_verification import pending_verification, verification_enabled
from .forms import AccountDetailsForm, RegistrationForm, LoginForm
from .turnstile import check as check_turnstile
from .services import register_user, authenticate_user, start_user_session, is_support_admin, EmailAlreadyRegisteredError, InvalidCredentialsError

from ..extensions import db
from ..models import User

from . import auth_bp

@auth_bp.get("/csrf")
def get_csrf_token():
    response = jsonify({
        "csrf_token": generate_csrf()
    })

    response.headers["Cache-Control"] = "no-store"

    return response

@auth_bp.post("/registration")
def register():
    payload = request.get_json(silent=True)

    if not isinstance(payload, dict):
        return {"error": "Send a JSON Object."}, 400

    google_signup = payload.get('google_signup') is True
    fields = ('name', 'email') if google_signup else ('name', 'email', 'password', 'confirm_password')

    for field in fields:
        if not isinstance(payload.get(field, ""), str):
            return {"error": f"The {field} field should be Text"}, 400

    payload["name"] = payload.get("name", "").strip()
    payload["email"] = payload.get("email", "").strip().lower()
    from .onboarding import pending_google_signup, consent_error
    invalid_consent = consent_error(payload)
    if invalid_consent:
        return invalid_consent
    challenge = check_turnstile(payload, 'register')
    if challenge:
        return challenge
    google_proof = None
    verification = None
    if load_test_auth_enabled():
        if google_signup:
            return {'error': 'Google signup is disabled in test mode.'}, 400
        if not is_test_email(payload["email"]):
            return {"error": "Test registration requires loadtest-<name>@example.com."}, 400
        if "verification_token" in payload:
            return {"error": "Email verification is disabled in test mode."}, 400
    elif google_signup:
        google_proof = pending_google_signup()
        if google_proof is None or 'verification_token' in payload:
            return {'error': 'Continue with Google again before finishing signup.'}, 400
        payload['email'] = google_proof['email']
    elif verification_enabled() or "verification_token" in payload:
        verification = pending_verification(payload.get("verification_token"))
        if verification is None:
            return {"error": "This verification link has expired or already been used. Request a new one."}, 400
        payload["email"] = verification.email

    form = AccountDetailsForm(data=payload) if google_proof else RegistrationForm(data=payload)

    if not form.validate():
        return {"errors": form.errors}, 400

    try:
        user = register_user(
            name=form.name.data,
            email=form.email.data,
            password=None if google_proof else form.password.data,
            verification=verification,
            google_subject=google_proof['subject'] if google_proof else None,
            accepted_policies=True,
            notifications_enabled=payload.get('notifications_enabled', False),
        )
    except EmailAlreadyRegisteredError as error:
        return {"errors": str(error)}, 409

    if google_proof:
        start_user_session(user)

    response = jsonify({
        "message": "Account created.",
        "signedIn": bool(google_proof),
        "user": {
            "id": user.id,
            "name": user.name,
            "avatar": user.avatar,
            "email": user.email,
            "isSupportAdmin": is_support_admin(user),
        },
    })

    response.headers["Cache-Control"] = "no-store"

    return response, 201

@auth_bp.post("/login")
def login():
    payload = request.get_json(silent=True)

    if not isinstance(payload, dict):
        return {"error": "Send a JSON Object."}, 400

    for field in ("email", "password"):
        if not isinstance(payload.get(field), str):
            return {"error": f"The {field} field should be Text"}, 400

    payload["email"] = payload.get("email", "").strip().lower()

    form = LoginForm(data=payload)

    if not form.validate():
        return {"error": form.errors}, 400

    challenge = check_turnstile(payload, 'login')
    if challenge:
        return challenge

    try:
        user = authenticate_user(
            email=form.email.data,
            password=form.password.data,
        )
    except InvalidCredentialsError as error:
        return {"error": str(error)}, 401

    start_user_session(user)

    response = jsonify({
        "message": "Logged in.",
        "user": {
            "id": user.id,
            "name": user.name,
            "avatar": user.avatar,
            "email": user.email,
            "isSupportAdmin": is_support_admin(user),
        },
    })

    response.headers["Cache-Control"] = "no-store"

    return response

@auth_bp.get("/me")
def get_current_user():
    user_id = session.get("user_id")

    user = (
        db.session.get(User, user_id)
        if user_id is not None
        else None
    )

    if user is None:
        if user_id is not None:
            session.clear()

        response = jsonify({
            "error": "Authentication required!"
        })
        response.status_code = 401
    else:
        # Upgrade sessions created before persistent sign-in was enabled.
        if not session.permanent:
            session.permanent = True
        response = jsonify({
            "user": {
                "id": user.id,
                "name": user.name,
                "avatar": user.avatar,
                "email": user.email,
                "isSupportAdmin": is_support_admin(user),
                "hasPassword": user.password_hash is not None,
            }
        })

    response.headers["Cache-Control"] = "no-store"

    return response

@auth_bp.post("/logout")
def logout():
    from hashlib import sha256
    from sqlalchemy import select
    from ..models.notifications import PushSubscription, PushDelivery, RoomPushDelivery
    data = request.get_json(silent=True) or {}
    endpoint = data.get('endpoint') if isinstance(data, dict) else None
    if isinstance(endpoint, str):
        row = db.session.scalar(select(PushSubscription).where(PushSubscription.user_id == session.get('user_id'), PushSubscription.endpoint_hash == sha256(endpoint.encode()).hexdigest()))
        if row:
            db.session.execute(db.delete(RoomPushDelivery).where(RoomPushDelivery.subscription_id == row.id))
            db.session.execute(db.delete(PushDelivery).where(PushDelivery.subscription_id == row.id))
            db.session.delete(row)
            db.session.commit()
    session.clear()

    response = jsonify({
        "message": "Logged Out!"
    })

    response.headers["Cache-Control"] = "no-store"

    return response
