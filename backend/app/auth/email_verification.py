from datetime import timedelta
from email.message import EmailMessage
from email.policy import SMTP
from hashlib import sha256
from pathlib import Path
from secrets import token_urlsafe
from time import time
from urllib.parse import urlencode

from flask import current_app, jsonify, render_template, request, send_from_directory, session
from sqlalchemy import delete, func, select, update
from sqlalchemy.exc import IntegrityError

from . import auth_bp
from .forms import VerificationEmailForm
from .google import safe_destination
from .load_test_mode import enabled as load_test_auth_enabled
from ..extensions import db
from ..gmail import GMAIL_CONFIG, send_gmail_message
from ..models import User
from ..models.email_verification import EmailVerification
from ..models.messaging import utc_now

LINK_LIFETIME = timedelta(minutes=30)
RESEND_DELAY = timedelta(minutes=1)
MAX_EMAILS_PER_MINUTE = 10


def verification_enabled():
    # Public signup fails closed even when the mail sender is misconfigured.
    # Isolated test fixtures can still exercise direct registration without mail.
    return not load_test_auth_enabled() and (not current_app.testing or any(
        current_app.config.get(key) for key in GMAIL_CONFIG))


@auth_bp.get("/verification-email-images/<any(wordmark.png,envelope.png):filename>")
def verification_email_image(filename):
    return send_from_directory(Path(current_app.static_folder) / "email", filename, max_age=86400)


def send_link(to_email, url, *, purpose="verification"):
    config = current_app.config
    expires_in_minutes = LINK_LIFETIME // timedelta(minutes=1)
    message = EmailMessage(policy=SMTP)
    message["From"] = f'Compose <{config["GMAIL_SENDER_EMAIL"]}>'
    message["To"] = to_email
    resetting = purpose == "reset"
    message["Subject"] = "Reset your Compose password" if resetting else "Verify your email for Compose"
    instruction = "Open this link to reset your Compose password:" if resetting else "Open this link to verify your email and finish creating your Compose account:"
    message.set_content(f"{instruction}\n\n{url}\n\nThis link expires in {expires_in_minutes} minutes. If you didn't request it, ignore this email.")
    image_origin = config.get("VERIFICATION_IMAGE_ORIGIN") or config["PUBLIC_APP_URL"]
    html = render_template(
        "auth/password_reset_email.html" if resetting else "auth/verification_email.html",
        verification_url=url,
        expires_in_minutes=expires_in_minutes,
        wordmark_url=image_origin + "/api/auth/verification-email-images/wordmark.png",
        envelope_url=image_origin + "/api/auth/verification-email-images/envelope.png",
    )
    message.add_alternative(html, subtype="html")
    return send_gmail_message(message)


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
    result = {"required": verification_enabled()}
    if load_test_auth_enabled():
        result["loadTestMode"] = True
    response = jsonify(result)
    response.headers["Cache-Control"] = "no-store"
    return response


@auth_bp.post("/registration/verification")
def request_verification():
    if load_test_auth_enabled():
        return {"error": "Email verification is disabled in test mode."}, 503
    missing = [key for key in (*GMAIL_CONFIG, "PUBLIC_APP_URL") if not current_app.config.get(key)]
    if missing:
        if verification_enabled():
            current_app.logger.warning("Email verification is missing settings: %s", ", ".join(missing))
        return {"error": "Email verification is unavailable."}, 503

    payload = request.get_json(silent=True)
    if not isinstance(payload, dict) or not isinstance(payload.get("email"), str):
        return {"error": "Enter a valid email address."}, 400
    form = VerificationEmailForm(data={"email": payload["email"].strip().lower()})
    if not form.validate():
        return {"errors": form.errors}, 400
    email = form.email.data

    if db.session.scalar(select(User.id).where(User.email == email)) is not None:
        return {"error": "An account with this email already exists. Sign in instead."}, 409

    response = {"message": "If the address can be registered, check your inbox for a verification link."}
    now = utc_now()
    cutoff = now - RESEND_DELAY
    # The CSRF session also limits how often a browser can request delivery.
    timestamp = int(time())
    if session.get("verification_requested_at", 0) > timestamp - int(RESEND_DELAY.total_seconds()):
        return response, 202
    session["verification_requested_at"] = timestamp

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
    return {'error': 'Verification email could not be sent. Continue with Google, or contact '
            'trilogicode@gmail.com if this keeps happening.', 'code': 'email_delivery_unavailable'}, 503
