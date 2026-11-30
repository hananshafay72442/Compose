from time import time

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from flask import session
from ..auth_limits import account_key, login_cooldowns, login_password_slot, password_slot
from sqlalchemy.exc import IntegrityError, SQLAlchemyError

from ..extensions import db
from ..models import User
from ..models.messaging import utc_now

password_hasher = PasswordHasher()
RECENT_SIGN_IN_SECONDS = 600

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

def _verify_password(password_hash, password):
    if password_hash is None:
        return False
    try:
        return password_hasher.verify(password_hash, password)
    except (VerificationError, InvalidHashError):
        return False


def verify_password(password_hash, password):
    if password_hash is None:
        return False
    with password_slot():
        return _verify_password(password_hash, password)

class EmailAlreadyRegisteredError(Exception):
    pass

class InvalidCredentialsError(Exception):
    pass

def register_user(name, email, password, verification=None):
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
        password_hash=hash_password(password),
        email_verified_at=utc_now() if verification is not None else None,
    )

    try:
        db.session.add(user)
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
    cooldowns = login_cooldowns()
    key = account_key(email)

    with login_password_slot():
        if cooldowns is not None:
            # Earlier requests may have reached the failure limit while this one waited.
            cooldowns.check(key)
        user = db.session.scalar(
            db.select(User).where(User.email == email)
        )
        if user is None or not _verify_password(user.password_hash, password):
            if cooldowns is not None:
                cooldowns.failed(key)
            raise InvalidCredentialsError("Invalid email or password.")
        if cooldowns is not None:
            cooldowns.clear(key)

    return user
