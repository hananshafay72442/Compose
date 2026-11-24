from datetime import timedelta
from hashlib import sha256
from secrets import token_urlsafe
from time import time
from urllib.parse import urlencode

import requests
from flask import current_app, jsonify, request, session
from sqlalchemy import delete, func, select, update
from sqlalchemy.exc import IntegrityError

from . import auth_bp
from .forms import VerificationEmailForm
from .google import safe_destination
from ..extensions import db
from ..models import User
from ..models.email_verification import EmailVerification
from ..models.messaging import utc_now

LINK_LIFETIME = timedelta(minutes=30)
RESEND_DELAY = timedelta(minutes=1)
MAX_EMAILS_PER_MINUTE = 10


def verification_enabled():
    return bool(current_app.config.get("BREVO_API_KEY") or current_app.config.get("VERIFICATION_FROM_EMAIL"))


def send_link(to_email, url):
    try:
        response = requests.post(
            "https://api.brevo.com/v3/smtp/email",
            headers={"api-key": current_app.config["BREVO_API_KEY"]},
            json={
                "sender": {"name": "Compose", "email": current_app.config["VERIFICATION_FROM_EMAIL"]},
                "to": [{"email": to_email}],
                "subject": "Verify your email for Compose",
                "textContent": (
                    f"Open this link to verify your email and finish creating your Compose account:\n\n{url}"
                    "\n\nThis link expires in 30 minutes. If you didn't request it, you can ignore this email."
                ),
            },
            timeout=(3, 7),
            allow_redirects=False,
        )
    except requests.RequestException:
        current_app.logger.warning("Verification email request failed.")
        return False
    if response.status_code != 201:
        current_app.logger.warning("Brevo rejected a verification email (HTTP %d).", response.status_code)
        return False
    return True


def token_hash(token):
    return sha256(token.encode()).hexdigest()


def pending_verification(token):
    if not isinstance(token, str) or len(token) != 43 or not token.isascii():
        return None
    return db.session.scalar(
        select(EmailVerification)
        .where(EmailVerification.token_hash == token_hash(token), EmailVerification.expires_at > utc_now())
        .with_for_update()
    )


@auth_bp.get("/registration/verification")
def verification_status():
    response = jsonify(required=verification_enabled())
    response.headers["Cache-Control"] = "no-store"
    return response


@auth_bp.post("/registration/verification")
def request_verification():
    if not all(current_app.config.get(key) for key in ("BREVO_API_KEY", "VERIFICATION_FROM_EMAIL", "PUBLIC_APP_URL")):
        return {"error": "Email verification is unavailable."}, 503

    payload = request.get_json(silent=True)
    if not isinstance(payload, dict) or not isinstance(payload.get("email"), str):
        return {"error": "Enter a valid email address."}, 400
    form = VerificationEmailForm(data={"email": payload["email"].strip().lower()})
    if not form.validate():
        return {"errors": form.errors}, 400
    email = form.email.data

    response = {"message": "If the address can be registered, check your inbox for a verification link."}
    now = utc_now()
    cutoff = now - RESEND_DELAY
    # The CSRF session also limits how often a browser can request delivery.
    timestamp = int(time())
    if session.get("verification_requested_at", 0) > timestamp - int(RESEND_DELAY.total_seconds()):
        return response, 202
    session["verification_requested_at"] = timestamp

    if db.session.scalar(select(User.id).where(User.email == email)):
        return response, 202
    if db.session.scalar(select(func.count()).select_from(EmailVerification).where(
        EmailVerification.sent_at > cutoff
    )) >= MAX_EMAILS_PER_MINUTE:
        return {"error": "Too many verification emails were requested. Try again in a minute."}, 429

    token = token_urlsafe(32)
    digest = token_hash(token)
    values = {"token_hash": digest, "sent_at": now, "expires_at": now + LINK_LIFETIME}
    existing = db.session.get(EmailVerification, email, with_for_update=True)
    if existing and existing.sent_at > cutoff:
        return response, 202
    if existing:
        db.session.execute(update(EmailVerification).where(EmailVerification.email == email).values(**values))
    else:
        db.session.add(EmailVerification(email=email, **values))

    db.session.execute(delete(EmailVerification).where(EmailVerification.expires_at <= now))
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return response, 202

    destination = payload.get("next")
    fragment = urlencode({
        "token": token,
        "next": safe_destination(destination if isinstance(destination, str) else None),
    })
    origin = current_app.config["PUBLIC_APP_URL"]
    if send_link(email, f"{origin}/verify-email#{fragment}"):
        return response, 202

    db.session.execute(delete(EmailVerification).where(EmailVerification.token_hash == digest))
    db.session.commit()
    session.pop("verification_requested_at", None)
    return {"error": "Could not send verification email. Please try again shortly."}, 503
