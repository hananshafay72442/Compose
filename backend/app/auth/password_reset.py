"""Queue recovery without an account lookup in the public request path."""
from datetime import timedelta
from secrets import token_urlsafe
from urllib.parse import urlencode
from flask import current_app, request, session
from sqlalchemy import delete, select, update
from sqlalchemy.exc import IntegrityError
from . import auth_bp
from .email_verification import send_link, token_hash
from .forms import VerificationEmailForm, ResetPasswordForm
from .turnstile import check as check_turnstile
from .services import hash_password
from ..extensions import db
from .mail import AUTH_MAIL_CONFIG, configured
from ..models import User
from ..models.password_reset import PasswordReset
from ..models.messaging import utc_now

LIFETIME = timedelta(minutes=30)
MESSAGE = {'message': 'If this address has a Compose password account, a reset link will arrive shortly. Check your spam folder too.'}
INVALID = {'error': 'This reset link has expired or already been used. Request a new link.'}


@auth_bp.after_request
def recovery_headers(response):
    if request.path.startswith('/api/auth/password/'):
        response.headers['Cache-Control'] = 'no-store'
        response.headers['Referrer-Policy'] = 'same-origin'
    return response


@auth_bp.post('/password/forgot')
def forgot_password():
    if not all(current_app.config.get(k) for k in (*AUTH_MAIL_CONFIG, 'PUBLIC_APP_URL')):
        return {'error': 'Password reset email is unavailable. Contact trilogicode@gmail.com.'}, 503
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or not isinstance(data.get('email'), str):
        return {'error': 'Enter a valid email address.'}, 400
    form = VerificationEmailForm(data={'email': data['email'].strip().lower()})
    if not form.validate():
        return {'errors': form.errors}, 400
    challenge = check_turnstile(data, 'forgot_password')
    if challenge:
        return challenge
    now = utc_now()
    row = db.session.get(PasswordReset, form.email.data, with_for_update=True)
    if row and row.requested_at > now - timedelta(minutes=1):
        return MESSAGE, 202
    if row is None:
        row = PasswordReset(email=form.email.data)
        db.session.add(row)
    row.requested_at, row.expires_at, row.queued = now, now + LIFETIME, True
    row.token_hash = row.user_id = row.session_version = None
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()  # A concurrent request already queued this address.
    return MESSAGE, 202


def dispatch_password_resets():
    """A dedicated worker resolves accounts and delivers queued recovery mail."""
    if not configured(): return
    now = utc_now()
    db.session.execute(delete(PasswordReset).where(PasswordReset.expires_at <= now))
    db.session.commit()
    for _ in range(5):
        row = db.session.scalar(select(PasswordReset).where(PasswordReset.queued.is_(True),
            PasswordReset.expires_at > utc_now()).order_by(PasswordReset.requested_at).limit(1).with_for_update(skip_locked=True))
        if row is None:
            break
        user = db.session.scalar(select(User).where(User.email == row.email))
        if user is None or user.password_hash is None:
            # Retain the cooldown row without revealing eligibility publicly.
            row.queued = False
            db.session.commit()
            continue
        token = token_urlsafe(32)
        digest = token_hash(token)
        row.token_hash, row.user_id, row.session_version, row.queued = digest, user.id, user.session_version, False
        email = row.email
        db.session.commit()
        url = current_app.config['PUBLIC_APP_URL'].rstrip('/') + '/reset-password#' + urlencode({'token': token})
        # No raw recovery token is written to the database or application logs.
        if not send_link(email, url, purpose='reset'):
            db.session.execute(update(PasswordReset).where(PasswordReset.token_hash == digest).values(token_hash=None))
            db.session.commit()


@auth_bp.post('/password/reset')
def reset_password():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return {'error': 'Send a JSON object.'}, 400
    token = data.get('token')
    if not isinstance(token, str) or len(token) != 43 or not token.isascii():
        return INVALID, 400
    if not all(isinstance(data.get(k), str) for k in ('password', 'confirm_password')):
        return {'error': 'Enter and confirm your new password.'}, 400
    form = ResetPasswordForm(data=data)
    if not form.validate():
        return {'errors': form.errors}, 400
    digest = token_hash(token)
    row = db.session.scalar(select(PasswordReset).where(PasswordReset.token_hash == digest,
        PasswordReset.queued.is_(False), PasswordReset.expires_at > utc_now()).with_for_update())
    if row is None:
        return INVALID, 400
    user_id, version = row.user_id, row.session_version
    password_hash = hash_password(form.password.data)
    # Both conditional writes must succeed in the same transaction, including on SQLite.
    consumed = db.session.execute(delete(PasswordReset).where(PasswordReset.token_hash == digest,
        PasswordReset.expires_at > utc_now()))
    changed = db.session.execute(update(User).where(User.id == user_id, User.session_version == version,
        User.password_hash.is_not(None)).values(password_hash=password_hash, session_version=User.session_version + 1))
    if consumed.rowcount != 1 or changed.rowcount != 1:
        db.session.rollback()
        return INVALID, 400
    db.session.commit()
    session.clear()
    from ..account.deletion import disconnect_account
    disconnect_account(user_id)
    return {'message': 'Password updated. Sign in with your new password. Other sessions have been signed out.'}
