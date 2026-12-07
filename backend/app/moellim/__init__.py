import time
import json
import click
from flask import Blueprint, current_app
from sqlalchemy import select, func
from ..extensions import db
from ..models.messaging import utc_now
from ..rooms.permissions import RoomAccessError
from ..account import current_user, payload
from .models import MoodleConnection, MoodleActivity, MoodlePush
from .client import Client, cipher, base_url, token_from_credentials, MoodleAPIUnavailable
from .web import WebClient, PREFIX

moellim_bp = Blueprint('moellim', __name__, url_prefix='/api/moellim')


def connection_data(row):
    secret = cipher().decrypt(row.token_ciphertext.encode()).decode() if row else ''
    web = secret.startswith(PREFIX)
    username = (row.remote_username or (json.loads(secret[len(PREFIX):]).get('username') if web else None)) if row else None
    from .providers import sites
    return {'provider': row.provider if row else None, 'platforms': sites(), 'connected': row is not None, 'configured': bool(current_app.config.get('MOODLE_TOKEN_KEY')),
            'siteUrl': (row.site_url or base_url()) if row else base_url(), 'displayName': row.display_name if row else None,
            'authMethod': ('web' if web else 'api') if row else None,
            'username': username,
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
    query = select(MoodleActivity).where(MoodleActivity.user_id == user.id, MoodleActivity.kind != 'course')
    if before:
        query = query.where(MoodleActivity.id < before)
    rows = db.session.scalars(query.order_by(MoodleActivity.id.desc()).limit(51)).all()
    return {**connection_data(db.session.get(MoodleConnection, user.id)),
            'courses': [activity_data(course) for course in db.session.scalars(select(MoodleActivity).where(
                MoodleActivity.user_id == user.id, MoodleActivity.kind == 'course').order_by(MoodleActivity.title))],
            'activities': [activity_data(row) for row in rows[:50]], 'nextCursor': rows[49].id if len(rows) > 50 else None}


def activity_data(row):
    return {'id': row.id, 'kind': row.kind, 'title': row.title, 'course': row.course,
            'description': row.description, 'url': row.url,
            'dueAt': row.due_at.isoformat() + 'Z' if row.due_at else None,
            'createdAt': row.created_at.isoformat() + 'Z'}


def deadline_data(row):
    connection = db.session.get(MoodleConnection, row.user_id)
    brand = {'moellim': 'Moellim', 'moodle': 'Moodle', 'canvas': 'Canvas'}.get(connection.provider if connection else 'moellim', 'University')
    return {'id': f'moodle-{row.id}', 'source': 'moellim', 'title': row.title,
            'roomName': brand + ' · ' + row.course, 'description': row.description,
            'dueAt': row.due_at.isoformat() + 'Z', 'completed': row.completed_at is not None, 'canEdit': False, 'canComplete': row.submitted_at is None, 'submitted': row.submitted_at is not None,
            'url': row.url, 'composeUrl': f'/dashboard/moellim?activity={row.id}',
            'overdue': row.due_at < utc_now()}


@moellim_bp.post('/connection')
def connect():
    user, data = current_user(), payload()
    encryption = cipher()
    from .providers import approved_site, CanvasClient
    provider = data.get('provider', 'moellim')
    site = approved_site(provider, data.get('siteUrl'))
    token = data.get('token')
    if provider != 'moellim' and not token:
        raise RoomAccessError('Use an authorized API token for this platform.')
    courses = []
    info = None
    if not token:
        username, password = data.get('username'), data.get('password')
        # Mobile keyboards and paste can add surrounding whitespace. Never modify passwords.
        if isinstance(username, str): username = username.strip()
        if not isinstance(username, str) or not 1 <= len(username) <= 254 or not isinstance(password, str) or not 1 <= len(password) <= 1024:
            raise RoomAccessError('Enter an API token or your Moodle username and password.')
        try:
            token = token_from_credentials(username, password)
        except MoodleAPIUnavailable:
            web = WebClient()
            try:
                info, courses = web.login(username, password)
                token = web.secret()
            finally:
                web.close()
    if not isinstance(token, str) or not 10 <= len(token.strip()) <= (50000 if info else 256):
        raise RoomAccessError('Enter a valid Moodle API token.')
    token = token.strip()
    info = info or (CanvasClient(token, site).profile() if provider == 'canvas' else (Client(token) if provider == 'moellim' else Client(token, site)).call('core_webservice_get_site_info'))
    if not isinstance(info, dict) or type(info.get('userid')) is not int:
        raise RoomAccessError('Moellim did not return a valid account.')
    row = db.session.get(MoodleConnection, user.id, with_for_update=True)
    if row and (row.provider != provider or (row.site_url or base_url()) != site):
        raise RoomAccessError('Disconnect your current university account before switching platforms.', 409)
    old_secret = encryption.decrypt(row.token_ciphertext.encode()).decode() if row else ''
    different_web_user = False
    if row and old_secret.startswith(PREFIX):
        import json
        different_web_user = not token.startswith(PREFIX) or json.loads(old_secret[len(PREFIX):])['username'] != json.loads(token[len(PREFIX):])['username']
    if row and (different_web_user or (not old_secret.startswith(PREFIX) and row.remote_user_id != info['userid'])):
        raise RoomAccessError('Disconnect the current Moellim account before connecting a different account.', 409)
    if row is None:
        row = MoodleConnection(user_id=user.id, remote_user_id=info['userid'])
        db.session.add(row)
    row.provider, row.site_url = provider, site
    row.token_ciphertext = encryption.encrypt(token.encode()).decode()
    row.remote_username = str(info['username'])[:254] if info.get('username') else (data['username'].strip() if isinstance(data.get('username'), str) else row.remote_username)
    row.display_name = str(info.get('fullname') or 'Moellim account')[:200]
    row.enabled, row.next_sync_at, row.error = True, utc_now(), None
    # Show courses immediately, even while the independent worker is starting.
    for item in courses:
        activity = db.session.scalar(select(MoodleActivity).where(MoodleActivity.user_id == user.id,
            MoodleActivity.source_key == item['source_key']))
        if activity:
            for key, value in item.items():
                setattr(activity, key, value)
        else:
            db.session.add(MoodleActivity(user_id=user.id, **item))
    db.session.commit()
    return connection_data(row), 201


@moellim_bp.post('/sync')
def sync_on_open():
    user = current_user()
    from .worker import synchronize_due
    # Same five-minute schedule and database lease as the independent worker.
    # A page visit can catch up after server sleep, without syncing other users.
    synchronize_due(user_id=user.id)
    return connection_data(db.session.get(MoodleConnection, user.id))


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
    from .models import UniversityRoomLink
    db.session.execute(db.delete(UniversityRoomLink).where(UniversityRoomLink.user_id == user_id))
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
    query = select(MoodleActivity).where(MoodleActivity.user_id == user.id, MoodleActivity.notified.is_(True), MoodleActivity.dismissed_at.is_(None))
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
        from ..background_workers import university_loop
        university_loop(app)


@moellim_bp.put('/activities/<int:activity_id>/completion')
def complete_activity(activity_id):
    user, data = current_user(), payload()
    row = db.session.get(MoodleActivity, activity_id, with_for_update=True)
    if not row or row.user_id != user.id or row.due_at is None:
        raise RoomAccessError('Deadline not found.', 404)
    if type(data.get('completed')) is not bool:
        raise RoomAccessError('Completed must be true or false.')
    if not data['completed'] and row.submitted_at:
        raise RoomAccessError('This assignment is submitted on your university platform.', 409)
    row.completed_at = (row.completed_at or utc_now()) if data['completed'] else None
    if not data['completed']:
        from .sharing import clear_linked_completions
        clear_linked_completions(row, user.id)
    db.session.commit()
    return deadline_data(row)
