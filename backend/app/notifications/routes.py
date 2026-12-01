import base64
import hashlib
import json
from datetime import timedelta
from urllib.parse import urlsplit
from flask import current_app, request
from sqlalchemy import select, func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import joinedload
from . import notifications_bp
from ..account import current_user, payload
from ..extensions import db
from ..models.events import RoomEvent
from ..models.notifications import EventNotification, PushSubscription, PushDelivery, RoomPushDelivery, UserSettings
from ..models.messaging import utc_now
from ..rooms.permissions import RoomAccessError


def valid_endpoint(endpoint):
    try:
        if not isinstance(endpoint, str) or not 1 <= len(endpoint) <= 2000:
            raise ValueError()
        url = urlsplit(endpoint)
        host = url.hostname or ''
        allowed = host in {'fcm.googleapis.com', 'updates.push.services.mozilla.com'} or host.endswith(('.push.apple.com', '.notify.windows.com'))
        if url.scheme != 'https' or not allowed or url.username or url.password or url.port not in (None, 443) or url.fragment:
            raise ValueError()
    except ValueError:
        raise RoomAccessError('This push notification provider is not supported.') from None
    return endpoint


def key(value, length):
    try:
        if not isinstance(value, str) or len(value) > 128:
            raise ValueError()
        decoded = base64.b64decode(value + '=' * (-len(value) % 4), altchars=b'-_', validate=True)
        if len(decoded) != length or (length == 65 and decoded[0] != 4):
            raise ValueError()
    except (ValueError, TypeError):
        raise RoomAccessError('Invalid browser subscription keys.') from None
    return value


@notifications_bp.errorhandler(RoomAccessError)
def error(error):
    db.session.rollback()
    return {'error': str(error)}, error.status


@notifications_bp.after_request
def no_cache(response):
    response.headers['Cache-Control'] = 'private, no-store'
    return response


@notifications_bp.get('')
def inbox():
    from .services import generate_due, notification_query, notification_data
    user = current_user()
    generate_due(user_id=user.id)
    query = notification_query(user.id)
    unread = db.session.scalar(select(func.count()).select_from(query.where(EventNotification.read_at.is_(None)).subquery()))
    before = request.args.get('before')
    if before:
        try:
            cursor = int(before)
            if not 0 < cursor <= 2147483647:
                raise ValueError()
        except ValueError:
            raise RoomAccessError('Invalid notification cursor.') from None
        query = query.where(EventNotification.id < cursor)
    rows = db.session.scalars(query.options(joinedload(EventNotification.event).joinedload(RoomEvent.room)).order_by(EventNotification.id.desc()).limit(31)).all()
    notices = [notification_data(row) for row in rows[:30]]
    if user.google_sub is not None and user.password_hash is None:
        unread += 1
        if not before:
            notices.insert(0, {'id': 'account-password', 'kind': 'account', 'actionRequired': True,
                'title': 'Add a password to your Compose account', 'roomName': 'Account security',
                'url': '/complete-account', 'read': False,
                'createdAt': utc_now().isoformat() + 'Z'})
    return {'notifications': notices, 'unread': unread,
            'nextCursor': rows[29].id if len(rows) > 30 else None}


@notifications_bp.post('/read')
def mark_read():
    user, data = current_user(), payload()
    if data.get('id') == 'account-password':
        return {'ok': True}  # The action remains until a password is actually saved.
    read = data.get('read', True)
    if type(read) is not bool or (not read and 'id' not in data):
        raise RoomAccessError('Choose a valid notification status.')
    query = db.update(EventNotification).where(EventNotification.user_id == user.id)
    if 'id' in data:
        if type(data['id']) is not int:
            raise RoomAccessError('Choose a valid notification.')
        query = query.where(EventNotification.id == data['id'])
    elif data.get('all') is not True:
        raise RoomAccessError('Choose a notification to mark read.')
    db.session.execute(query.values(read_at=utc_now() if read else None))
    db.session.commit()
    return {'ok': True}


@notifications_bp.get('/push-config')
def push_config():
    from .room_push import push_configured
    current_user()
    configured = push_configured()
    return {'configured': configured, 'publicKey': current_app.config.get('VAPID_PUBLIC_KEY') if configured else None}


@notifications_bp.post('/subscriptions')
def subscribe():
    user, data = current_user(), payload()
    endpoint = valid_endpoint(data.get('endpoint'))
    keys = data.get('keys')
    if not isinstance(keys, dict):
        raise RoomAccessError('Invalid browser subscription keys.')
    p256dh, auth = key(keys.get('p256dh'), 65), key(keys.get('auth'), 16)
    digest = hashlib.sha256(endpoint.encode()).hexdigest()
    row = db.session.scalar(select(PushSubscription).where(PushSubscription.endpoint_hash == digest))
    if row is None:
        row = PushSubscription(user_id=user.id, endpoint=endpoint, endpoint_hash=digest, p256dh=p256dh, auth=auth)
        db.session.add(row)
    else:
        # A shared browser is bound to its most recently opted-in account.
        if row.user_id != user.id:
            db.session.execute(db.delete(RoomPushDelivery).where(RoomPushDelivery.subscription_id == row.id))
            db.session.execute(db.delete(PushDelivery).where(PushDelivery.subscription_id == row.id))
        row.user_id, row.p256dh, row.auth = user.id, p256dh, auth
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        raise RoomAccessError('Subscription changed. Try enabling notifications again.', 409) from None
    return {'ok': True}, 201


@notifications_bp.delete('/subscriptions')
def unsubscribe():
    user, data = current_user(), payload()
    endpoint = data.get('endpoint')
    if not isinstance(endpoint, str):
        raise RoomAccessError('Choose a browser subscription.')
    row = db.session.scalar(select(PushSubscription).where(PushSubscription.user_id == user.id, PushSubscription.endpoint_hash == hashlib.sha256(endpoint.encode()).hexdigest()))
    if row:
        db.session.execute(db.delete(RoomPushDelivery).where(RoomPushDelivery.subscription_id == row.id))
        db.session.execute(db.delete(PushDelivery).where(PushDelivery.subscription_id == row.id))
        db.session.delete(row)
        db.session.commit()
    return {'ok': True}


@notifications_bp.get('/room-activity')
def room_activity():
    from .room_alerts import alert_data, generate_deadline_alerts, room_alert_query
    from ..models import RoomAlert

    user = current_user()
    if not request.args.get('before'):
        generate_deadline_alerts(user.id)
    query = room_alert_query(user.id)
    unread = db.session.scalar(select(func.count()).select_from(
        query.where(RoomAlert.read_at.is_(None)).subquery()))
    before = request.args.get('before')
    if before:
        if not before.isascii() or len(before) > 10 or not before.isdecimal() or not 0 < int(before) <= 2147483647:
            raise RoomAccessError('Invalid notification cursor.')
        query = query.where(RoomAlert.id < int(before))
    rows = db.session.execute(query.order_by(RoomAlert.id.desc()).limit(31)).all()
    return {'notifications': [alert_data(row, room) for row, room in rows[:30]],
            'unread': unread, 'nextCursor': rows[29][0].id if len(rows) > 30 else None}


@notifications_bp.post('/room-activity/read')
def read_room_activity():
    from ..models import RoomAlert

    user, data = current_user(), payload()
    read = data.get('read', True)
    if type(read) is not bool or (not read and 'id' not in data):
        raise RoomAccessError('Choose a valid notification status.')
    query = db.update(RoomAlert).where(RoomAlert.user_id == user.id)
    if data.get('all') is not True:
        item = data.get('id')
        if type(item) is not int or not -2147483647 <= item < 0:
            raise RoomAccessError('Choose a notification.')
        row = db.session.get(RoomAlert, -item)
        if row is None or row.user_id != user.id:
            raise RoomAccessError('Notification not found.', 404)
        if read:
            query = query.where(RoomAlert.room_id == row.room_id, RoomAlert.group_key == row.group_key, RoomAlert.id <= row.id)
        else:
            query = query.where(RoomAlert.id == row.id)
    db.session.execute(query.values(read_at=utc_now() if read else None))
    db.session.commit()
    return {'ok': True}

@notifications_bp.post('/test')
def test_device_push():
    from pywebpush import webpush, WebPushException
    from .room_push import push_configured
    user, data = current_user(), payload()
    if not push_configured():
        raise RoomAccessError('Push notifications are not configured on the server.',503)
    settings=db.session.get(UserSettings,user.id)
    if not settings or not settings.push_enabled or not settings.notifications_enabled:
        raise RoomAccessError('Enable device and room notifications first.',409)
    endpoint=valid_endpoint(data.get('endpoint'))
    sub=db.session.scalar(select(PushSubscription).where(PushSubscription.user_id==user.id,
        PushSubscription.endpoint_hash==hashlib.sha256(endpoint.encode()).hexdigest()))
    if not sub:
        raise RoomAccessError('This browser is not registered. Reconnect it in Settings.',404)
    now=utc_now()
    from sqlalchemy import or_
    claim=db.session.execute(db.update(PushSubscription).where(PushSubscription.id==sub.id,PushSubscription.user_id==user.id,
        or_(PushSubscription.last_test_at.is_(None),PushSubscription.last_test_at<=now-timedelta(seconds=30))).values(last_test_at=now))
    db.session.commit()
    if claim.rowcount!=1:
        raise RoomAccessError('Please wait 30 seconds between notification tests.',429)
    # Diagnostics are explicitly initiated by the user, never on the messaging path.
    try:
        webpush(subscription_info={'endpoint':sub.endpoint,'keys':{'p256dh':sub.p256dh,'auth':sub.auth}},
            data=json.dumps({'title':'Test notification','body':'Device notifications are working.',
                             'url':'/dashboard/settings','tag':'compose-test'}),
            vapid_private_key=current_app.config['VAPID_PRIVATE_KEY'],
            vapid_claims={'sub':current_app.config['VAPID_SUBJECT']},ttl=120,timeout=5)
    except WebPushException as exc:
        status=getattr(getattr(exc,'response',None),'status_code',None)
        current_app.logger.warning('Device push test rejected (HTTP %s).',status)
        if status in (404,410):
            raise RoomAccessError('This subscription expired. Turn off notifications and enable them again.',409)
        if status in (400,401,403):
            raise RoomAccessError('Push provider rejected the subscription or VAPID credentials. Reconnect the browser and check the server key pair.',502)
        raise RoomAccessError('Push provider unavailable. Try again later.',502)
    except Exception as exc:
        current_app.logger.warning('Device push test failed (%s).',type(exc).__name__)
        raise RoomAccessError('Server could not send the test notification. Check Render logs and VAPID keys.',502)
    current_app.logger.info('Device push test accepted by provider.')
    return {'ok':True}


@notifications_bp.post('/dismiss')
def dismiss_notification():
    from ..models import RoomAlert
    from ..moellim.models import MoodleActivity, MoodlePush
    from ..extensions import socketio

    user, data = current_user(), payload()
    item = data.get('id')
    if item == 'account-password':
        raise RoomAccessError('Add a password to clear this account reminder.', 409)
    if isinstance(item, str) and item.startswith('moodle-'):
        raw = item.removeprefix('moodle-')
        if not raw.isascii() or not raw.isdecimal() or len(raw) > 10 or not 0 < int(raw) <= 2147483647:
            raise RoomAccessError('Choose a valid notification.')
        model, ident, delivery, foreign_key = MoodleActivity, int(raw), MoodlePush, MoodlePush.activity_id
    elif type(item) is int and 0 < abs(item) <= 2147483647:
        model, ident, delivery, foreign_key = (RoomAlert, -item, RoomPushDelivery, RoomPushDelivery.alert_id) if item < 0 else (EventNotification, item, PushDelivery, PushDelivery.notification_id)
    else:
        raise RoomAccessError('Choose a valid notification.')
    row = db.session.get(model, ident)
    if row is None or row.user_id != user.id:
        raise RoomAccessError('Notification not found.', 404)
    scope = [model.user_id == user.id, model.id == ident]
    if model is RoomAlert:
        # Remove only the existing part of this group; later alerts remain visible.
        scope = [RoomAlert.user_id == user.id, RoomAlert.room_id == row.room_id,
                 RoomAlert.group_key == row.group_key, RoomAlert.id <= ident]
    ids = select(model.id).where(*scope)
    now = utc_now()
    db.session.execute(db.update(delivery).where(foreign_key.in_(ids), delivery.sent_at.is_(None)).values(sent_at=now))
    db.session.execute(db.update(model).where(*scope).values(dismissed_at=now, read_at=now))
    db.session.commit()
    socketio.emit('notifications:changed', {}, to=f'user:{user.id}')
    return {'ok': True}
