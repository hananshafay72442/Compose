from flask import Blueprint, session, request
from sqlalchemy import select, func
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
from ..extensions import db
from ..auth.services import hash_password, recently_authenticated, start_user_session, verify_password
from ..models import RoomAlert, RoomMember, User
from ..models.messaging import utc_now
from ..models.notifications import DEFAULT_DEADLINE_REMINDER_MINUTES, RoomPushDelivery, UserSettings
from ..rooms.permissions import RoomAccessError
from .deletion import delete_account, disconnect_account

account_bp = Blueprint('account', __name__, url_prefix='/api/account')
REMINDER_MINUTES = {15, 30, 60, 120, 1440, 10080}


def current_user(*, lock=False):
    user_id = session.get('user_id')
    user = db.session.get(User, user_id, with_for_update=lock) if user_id else None
    if user is None:
        raise RoomAccessError('Please sign in again.', 401)
    return user


def payload():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise RoomAccessError('Send a JSON object.')
    return data


def reminder_minutes(value, *, optional=False):
    if optional and value is None:
        return None
    if type(value) is not int or value not in REMINDER_MINUTES | ({0} if optional else set()):
        raise RoomAccessError('Choose a valid reminder time.')
    return value


def settings_data(user_id):
    row = db.session.get(UserSettings, user_id)
    return {'notificationsEnabled': row.notifications_enabled if row else True,
            'reminderMinutes': row.reminder_minutes if row else 30,
            'deadlineReminderMinutes': row.deadline_reminder_minutes if row else DEFAULT_DEADLINE_REMINDER_MINUTES,
            'deadlineFifteenEnabled': row.deadline_fifteen_enabled if row else True,
            'deadlineDueEnabled': row.deadline_due_enabled if row else True,
            'timezone': row.timezone if row else None,
            'pushEnabled': row.push_enabled if row else False}


def profile_data(user):
    return {'id': user.id, 'name': user.name, 'email': user.email, 'bio': user.bio, 'avatar': user.avatar,
            'googleLinked': user.google_sub is not None,
            'githubLogin': user.github_login, 'hasPassword': user.password_hash is not None,
            'setupRequired': user.password_hash is None,
            'recentlyAuthenticated': recently_authenticated(),
            'roomCount': db.session.scalar(select(func.count()).select_from(RoomMember).where(RoomMember.user_id == user.id))}


@account_bp.errorhandler(RoomAccessError)
def error(error):
    db.session.rollback()
    return {'error': str(error)}, error.status


@account_bp.after_request
def no_cache(response):
    response.headers['Cache-Control'] = 'private, no-store'
    return response


@account_bp.get('')
def account():
    user = current_user()
    return {'user': profile_data(user), 'settings': settings_data(user.id)}


@account_bp.patch('/profile')
def profile():
    user = current_user()
    data = payload()
    name, bio = data.get('name', user.name), data.get('bio', user.bio)
    if not isinstance(name, str) or not 1 <= len(name.strip()) <= 100:
        raise RoomAccessError('Your name must be between 1 and 100 characters.')
    if not isinstance(bio, str) or len(bio.strip()) > 240:
        raise RoomAccessError('Your bio must be 240 characters or fewer.')
    avatar = data.get('avatar', user.avatar)
    if avatar is not None and (not isinstance(avatar, str) or avatar not in {f'portrait-{i}' for i in range(1, 10)}):
        raise RoomAccessError('Choose one of the available profile avatars.')
    user.avatar = avatar
    user.name, user.bio = name.strip(), bio.strip()
    db.session.commit()
    return {'user': profile_data(user)}


@account_bp.delete('')
def remove_account():
    user = current_user(lock=True)
    if not recently_authenticated():
        raise RoomAccessError('Sign in again to delete your account.', 403)
    if payload().get('confirmation') != 'DELETE':
        raise RoomAccessError('Type DELETE to confirm account deletion.')

    user_id = user.id
    delete_account(user)
    session.clear()
    disconnect_account(user_id)
    return {'deleted': True}


@account_bp.put('/password')
def change_password():
    user, data = current_user(lock=True), payload()
    current, new = data.get("currentPassword"), data.get("newPassword")
    if user.password_hash is None:
        raise RoomAccessError("This account signs in with Google.", 409)
    if not isinstance(current, str) or len(current) > 128 or not verify_password(user.password_hash, current):
        raise RoomAccessError("The current password is incorrect.", 403)
    if not isinstance(new, str) or not 15 <= len(new) <= 128 or not new.strip():
        raise RoomAccessError("Use a password between 15 and 128 characters.")
    if new == current or new != data.get("confirmPassword"):
        raise RoomAccessError("Choose a different password and confirm it.")
    user.password_hash = hash_password(new)
    user.session_version += 1
    db.session.commit()
    start_user_session(user)
    disconnect_account(user.id)
    return {"ok": True}


@account_bp.post('/setup')
def finish_account_setup():
    """Add the first password only after a recent authenticated sign-in."""
    from ..auth.forms import RegistrationForm
    from ..auth.onboarding import POLICY_VERSION, consent_error
    user, data = current_user(lock=True), payload()
    if user.password_hash is not None:
        raise RoomAccessError('A password is already set. Use Change password in your profile.', 409)
    if not recently_authenticated():
        return {'error': 'Sign in again with Google before adding your password.',
                'code': 'reauthentication_required'}, 403
    invalid_consent = consent_error(data)
    if invalid_consent:
        return invalid_consent
    for key in ('name', 'password', 'confirm_password'):
        if not isinstance(data.get(key), str):
            raise RoomAccessError('Enter your name and confirm your new password.')
    form = RegistrationForm(data={**data, 'name': data['name'].strip(), 'email': user.email})
    if not form.validate():
        return {'error': ' '.join(f"{field.replace('_', ' ')}: {' '.join(errors)}" for field, errors in form.errors.items())}, 400
    password_hash = hash_password(form.password.data)
    now = utc_now()
    # A replay or another tab cannot overwrite an already-set password.
    changed = db.session.execute(db.update(User).where(User.id == user.id,
        User.password_hash.is_(None), User.session_version == session.get('version', 0)).values(
            name=form.name.data, password_hash=password_hash, terms_accepted_at=now,
            privacy_acknowledged_at=now, policy_version=POLICY_VERSION,
            session_version=User.session_version + 1))
    if changed.rowcount != 1:
        db.session.rollback()
        raise RoomAccessError('Account setup changed in another tab. Reload to continue.', 409)
    row = db.session.get(UserSettings, user.id)
    if row is None:
        row = UserSettings(user_id=user.id)
        db.session.add(row)
    row.notifications_enabled = data.get('notifications_enabled', False)
    if not row.notifications_enabled:
        row.push_enabled = False
    db.session.commit()
    db.session.refresh(user)
    start_user_session(user)
    disconnect_account(user.id)
    return {'user': profile_data(user), 'message': 'Password added. Your other sessions have been signed out.'}


@account_bp.patch('/settings')
def settings():
    user, data = current_user(), payload()
    row = db.session.get(UserSettings, user.id)
    if row is None:
        row = UserSettings(user_id=user.id)
        db.session.add(row)
    for key, column in [('notificationsEnabled', 'notifications_enabled'), ('pushEnabled', 'push_enabled'),
                        ('deadlineFifteenEnabled', 'deadline_fifteen_enabled'), ('deadlineDueEnabled', 'deadline_due_enabled')]:
        if key in data:
            if type(data[key]) is not bool:
                raise RoomAccessError(f'{key} must be true or false.')
            setattr(row, column, data[key])
    if 'reminderMinutes' in data:
        row.reminder_minutes = reminder_minutes(data['reminderMinutes'])
    if 'deadlineReminderMinutes' in data:
        minutes = data['deadlineReminderMinutes']
        if type(minutes) is not int or minutes not in REMINDER_MINUTES | {0}:
            raise RoomAccessError('Choose a valid deadline reminder time.')
        if minutes != row.deadline_reminder_minutes:
            now = utc_now()
            # Let the worker recalculate reminders deferred by a previous preference.
            due_alerts = select(RoomAlert.id).where(RoomAlert.user_id == user.id, RoomAlert.kind == 'due')
            db.session.execute(db.update(RoomPushDelivery).where(
                RoomPushDelivery.alert_id.in_(due_alerts), RoomPushDelivery.sent_at.is_(None),
                RoomPushDelivery.attempts == 0, RoomPushDelivery.available_at > now,
            ).values(available_at=now))
        row.deadline_reminder_minutes = minutes
    if 'timezone' in data:
        zone = data['timezone']
        try:
            if not isinstance(zone, str) or len(zone) > 64:
                raise ValueError()
            ZoneInfo(zone)
        except (ValueError, ZoneInfoNotFoundError):
            raise RoomAccessError('Choose a valid time zone.') from None
        row.timezone = zone
    db.session.commit()
    return {'settings': settings_data(user.id)}
