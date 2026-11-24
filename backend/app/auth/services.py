from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from sqlalchemy.exc import IntegrityError, SQLAlchemyError

from ..extensions import db
from ..models import User
from ..models.messaging import utc_now

password_hasher = PasswordHasher()

def hash_password(password):
    return password_hasher.hash(password)

def verify_password(password_hash, password):
    if password_hash is None:
        return False
    try:
        password_hasher.verify(password_hash, password)
    except VerifyMismatchError:
        return False

    return True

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
