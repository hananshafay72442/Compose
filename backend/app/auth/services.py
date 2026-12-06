from time import time

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from flask import current_app, session
from ..auth_limits import password_slot
from sqlalchemy.exc import IntegrityError, SQLAlchemyError

from ..extensions import db
from ..models import User
from ..models.messaging import utc_now

password_hasher = PasswordHasher()
RECENT_SIGN_IN_SECONDS = 600

def is_support_admin(user):
    """One server-side authority for portal routing and privileged endpoints."""
    allowed = {email.strip().lower() for email in current_app.config.get('SUPPORT_ADMIN_EMAILS', '').split(',') if email.strip()}
    return bool(user and user.email_verified_at and user.email.lower() in allowed)


def start_user_session(user):
    session.clear()
    session.permanent = True
    session["user_id"] = user.id
    session["version"] = user.session_version
    session["authenticated_at"] = int(time())

def recently_authenticated():
    signed_in_at = session.get("authenticated_at")
    return isinstance(signed_in_at, int) and 0 <= time() - signed_in_at < RECENT_SIGN_IN_SECONDS


def session_user():
    user_id = session.get("user_id")
    user = db.session.get(User, user_id) if user_id else None
    return user if user and user.session_version == session.get("version", 0) else None

def hash_password(password):
    with password_slot():
        return password_hasher.hash(password)

def verify_password(password_hash, password):
    if password_hash is None:
        return False
    try:
        with password_slot():
            password_hasher.verify(password_hash, password)
    except (VerificationError, InvalidHashError):
        return False

    return True

class EmailAlreadyRegisteredError(Exception):
    pass

class InvalidCredentialsError(Exception):
    pass

def register_user(name, email, password, verification=None, *, google_subject=None,
                  accepted_policies=False, notifications_enabled=False):
    name = name.strip()
    email = email.strip().lower()

    existing_user = db.session.scalar(
        db.select(User).where(User.email == email)
    )

    if existing_user is not None:
        raise EmailAlreadyRegisteredError(
            "An account with this email already exists."
        )

    user = User(
        name=name,
        email=email,
        password_hash=hash_password(password) if password is not None else None,
        email_verified_at=utc_now() if verification is not None or google_subject is not None else None,
        google_sub=google_subject,
        terms_accepted_at=utc_now() if accepted_policies else None,
        privacy_acknowledged_at=utc_now() if accepted_policies else None,
    )
    if accepted_policies:
        from .onboarding import POLICY_VERSION
        user.policy_version = POLICY_VERSION

    try:
        db.session.add(user)
        db.session.flush()
        from ..models.notifications import UserSettings
        db.session.add(UserSettings(user_id=user.id, notifications_enabled=notifications_enabled,
                                    workspace_tour_seen=False, room_tour_seen=False))
        if verification is not None:
            db.session.delete(verification)
        db.session.commit()
    except IntegrityError as error:
        db.session.rollback()

        existing_user = db.session.scalar(
            db.select(User).where(User.email == email)
        )

        if existing_user is not None:
            raise EmailAlreadyRegisteredError(
                "An account with this email already exists."
            ) from error

        raise
    except SQLAlchemyError:
        db.session.rollback()
        raise

    return user

def authenticate_user(email, password):
    email = email.strip()

    user = db.session.scalar(
        db.select(User).where(User.email == email)
    )

    if user is None:
        raise InvalidCredentialsError(
            "Invalid email or password."
        )

    if not verify_password(user.password_hash, password):
        raise InvalidCredentialsError(
            "Invalid email or password."
        )

    return user
