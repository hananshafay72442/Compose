import time
import click
from flask import Blueprint, current_app
from sqlalchemy import select, func
from ..extensions import db
from ..models.messaging import utc_now
from ..rooms.permissions import RoomAccessError
from ..account import current_user, payload
from .models import MoodleConnection, MoodleActivity, MoodlePush
from .client import Client, cipher, base_url, token_from_credentials

moellim_bp = Blueprint('moellim', __name__, url_prefix='/api/moellim')


def connection_data(row):
    return {'connected': row is not None, 'configured': bool(current_app.config.get('MOODLE_TOKEN_KEY')),
            'siteUrl': base_url(), 'displayName': row.display_name if row else None,
            'enabled': row.enabled if row else True, 'notify': row.notify if row else True,
            'lastSyncAt': row.last_sync_at.isoformat() + 'Z' if row and row.last_sync_at else None,
            'nextSyncAt': row.next_sync_at.isoformat() + 'Z' if row else None,
            'error': row.error if row else None}


@moellim_bp.errorhandler(RoomAccessError)
def error(err):
    db.session.rollback()
    return {'error': str(err)}, err.status


@moellim_bp.after_request
def private(response):
    response.headers['Cache-Control'] = 'private, no-store'
    return response


@moellim_bp.get('')
def status():
    user = current_user()
    from flask import request
    before = request.args.get('before', type=int)
    query = select(MoodleActivity).where(MoodleActivity.user_id == user.id)
    if before:
        query = query.where(MoodleActivity.id < before)
    rows = db.session.scalars(query.order_by(MoodleActivity.id.desc()).limit(51)).all()
    return {**connection_data(db.session.get(MoodleConnection, user.id)),
            'activities': [activity_data(row) for row in rows[:50]], 'nextCursor': rows[49].id if len(rows) > 50 else None}


def activity_data(row):
    return {'id': row.id, 'kind': row.kind, 'title': row.title, 'course': row.course,
            'description': row.description, 'url': row.url,
            'dueAt': row.due_at.isoformat() + 'Z' if row.due_at else None,
            'createdAt': row.created_at.isoformat() + 'Z'}


@moellim_bp.post('/connection')
def connect():
    user, data = current_user(), payload()
    encryption = cipher()
    token = data.get('token')
    if not token:
        username, password = data.get('username'), data.get('password')
        if not isinstance(username, str) or not 1 <= len(username) <= 254 or not isinstance(password, str) or not 1 <= len(password) <= 1024:
            raise RoomAccessError('Enter an API token or your Moodle username and password.')
        token = token_from_credentials(username, password)
    if not isinstance(token, str) or not 10 <= len(token.strip()) <= 256:
        raise RoomAccessError('Enter a valid Moodle API token.')
    token = token.strip()
    info = Client(token).call('core_webservice_get_site_info')
    if not isinstance(info, dict) or type(info.get('userid')) is not int:
        raise RoomAccessError('Moellim did not return a valid account.')
    row = db.session.get(MoodleConnection, user.id, with_for_update=True)
    if row and row.remote_user_id != info['userid']:
        raise RoomAccessError('Disconnect the current Moellim account before connecting a different account.', 409)
    if row is None:
        row = MoodleConnection(user_id=user.id, remote_user_id=info['userid'])
        db.session.add(row)
    row.token_ciphertext = encryption.encrypt(token.encode()).decode()
    row.display_name = str(info.get('fullname') or 'Moellim account')[:200]
    row.enabled, row.next_sync_at, row.error = True, utc_now(), None
    db.session.commit()
    return connection_data(row), 201


@moellim_bp.patch('/connection')
def settings():
    user, data = current_user(), payload()
    row = db.session.get(MoodleConnection, user.id, with_for_update=True)
    if not row:
        raise RoomAccessError('Connect your Moellim account first.', 404)
    for key in ('enabled', 'notify'):
        if key in data:
            if type(data[key]) is not bool:
                raise RoomAccessError('Choose a valid synchronization setting.')
            setattr(row, key, data[key])
    if data.get('syncNow') is True or data.get('enabled') is True:
        row.next_sync_at = utc_now()
    db.session.commit()
    return connection_data(row)


def disconnect_user(user_id):
    ids = select(MoodleActivity.id).where(MoodleActivity.user_id == user_id)
    db.session.execute(db.delete(MoodlePush).where(MoodlePush.activity_id.in_(ids)))
    db.session.execute(db.delete(MoodleActivity).where(MoodleActivity.user_id == user_id))
    db.session.execute(db.delete(MoodleConnection).where(MoodleConnection.user_id == user_id))


@moellim_bp.delete('/connection')
def disconnect():
    disconnect_user(current_user().id)
    db.session.commit()
    return {'ok': True}


@moellim_bp.get('/notifications')
def notifications():
    user = current_user()
    query = select(MoodleActivity).where(MoodleActivity.user_id == user.id, MoodleActivity.notified.is_(True))
    unread = db.session.scalar(select(func.count()).select_from(query.where(MoodleActivity.read_at.is_(None)).subquery()))
    from flask import request
    before = request.args.get('before', type=int)
    if before:
        query = query.where(MoodleActivity.id < before)
    rows = db.session.scalars(query.order_by(MoodleActivity.id.desc()).limit(31)).all()
    return {'notifications': [{'id': f'moodle-{row.id}', 'kind': 'moodle', 'title': row.title,
             'roomName': row.course, 'url': f'/dashboard/moellim?activity={row.id}',
             'read': row.read_at is not None, 'createdAt': row.created_at.isoformat() + 'Z'} for row in rows[:30]],
            'unread': unread, 'nextCursor': rows[29].id if len(rows) > 30 else None}


@moellim_bp.post('/notifications/read')
def read():
    user, data = current_user(), payload()
    query = db.update(MoodleActivity).where(MoodleActivity.user_id == user.id)
    if 'id' in data:
        try:
            item_id = int(str(data['id']).removeprefix('moodle-'))
        except ValueError:
            raise RoomAccessError('Choose a valid activity.') from None
        query = query.where(MoodleActivity.id == item_id)
    elif data.get('all') is not True:
        raise RoomAccessError('Choose notifications to mark read.')
    if type(data.get('read', True)) is not bool:
        raise RoomAccessError('Choose a valid read status.')
    db.session.execute(query.values(read_at=utc_now() if data.get('read', True) else None))
    db.session.commit()
    return {'ok': True}


def register_commands(app):
    @app.cli.command('moellim-worker')
    def worker():
        from .worker import synchronize_due, deliver_push
        click.echo('Moellim worker started. Synchronization interval is five minutes.')
        while True:
            try:
                synchronize_due()
                deliver_push()
            except Exception:
                db.session.rollback()
                app.logger.error('Moellim worker iteration failed. Check database and encryption configuration.')
            finally:
                db.session.remove()
            time.sleep(10)
