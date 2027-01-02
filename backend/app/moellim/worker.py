import json
from datetime import timedelta
from flask import current_app
from sqlalchemy import or_, select, tuple_
from pywebpush import webpush, WebPushException
from ..extensions import db, socketio
from ..models.messaging import utc_now
from ..models.notifications import PushSubscription, UserSettings
from ..notifications.room_push import push_configured
from .models import MoodleConnection, MoodleActivity, MoodlePush, existing_activities
from .deadline_identity import module_link_key
from .client import Client, cipher, MoodleError
from .web import WebClient, PREFIX
from .uploads import UploadScan
from .calendar import CalendarClient, PREFIX as CALENDAR_PREFIX


def sync_delay(user_id, calendar=False, failures=0):
    minutes = min(60, 5 * 2 ** min(failures, 4)) if failures else (15 if calendar else 5)
    return timedelta(minutes=minutes, seconds=user_id % 45)


def synchronize_due(now=None, user_id=None):
    now = now or utc_now()
    eligible = (MoodleConnection.enabled.is_(True), MoodleConnection.next_sync_at <= now,
                or_(MoodleConnection.lease_until.is_(None), MoodleConnection.lease_until <= now))
    query = select(MoodleConnection.user_id).where(*eligible)
    if user_id is not None:
        query = query.where(MoodleConnection.user_id == user_id)
    ids = db.session.scalars(query.order_by(MoodleConnection.next_sync_at,MoodleConnection.user_id).limit(20)).all()
    for uid in ids:
        claimed = db.session.execute(db.update(MoodleConnection).where(MoodleConnection.user_id == uid, *eligible)
            .values(lease_until=now + timedelta(minutes=30)))
        db.session.commit()
        if claimed.rowcount != 1:
            continue
        row = db.session.get(MoodleConnection, uid, populate_existing=True)
        if not row:
            continue
        encrypted, remote_id = row.token_ciphertext, row.remote_user_id
        provider,site_url,display_name=row.provider,row.site_url,row.display_name
        details_json = row.details_json

        db.session.rollback()  # Do not hold a connection while waiting for the university server.
        try:
            token = cipher().decrypt(encrypted.encode()).decode()
            from .providers import CanvasClient, approved_site
            calendar = token.startswith(CALENDAR_PREFIX)
            site = site_url if calendar else approved_site(provider, site_url)
            if calendar:
                client = CalendarClient(token)
            elif provider == 'canvas':
                client = CanvasClient(token, site)
            elif token.startswith(PREFIX):
                client = WebClient(token)
            else:
                client = Client(token, site)
            uploads = None
            if provider == 'moellim' and not calendar:
                uploads = UploadScan(json.loads(details_json or '{}').get('uploads', {}))
                client.uploads = uploads
            previous = []
            if isinstance(client, WebClient):
                from .submissions import candidates
                previous = candidates(uid)
                db.session.rollback()
            try:
                rows = client.activities(remote_id)
                if isinstance(client, WebClient):
                    from .submissions import reconcile_web
                    rows = reconcile_web(client, rows, previous, site, now)
                identity = {}
                if isinstance(client, WebClient):
                    identity['username'] = client.username
                    if display_name == client.username:
                        identity['fullname'] = client.profile_name()
                else:
                    identity = getattr(client, 'identity', {})
                updated_token = client.secret() if isinstance(client, (WebClient, CalendarClient)) else token
            finally:
                if isinstance(client, WebClient):
                    client.close()
            db.session.rollback()
            row = db.session.get(MoodleConnection, uid, with_for_update=True)
            if not row or row.token_ciphertext != encrypted:
                # A reconnect may have already started a newer job with its own lease.
                db.session.rollback()
                continue
            if not row.enabled:
                row.lease_until = None
                db.session.commit()
                continue
            row.token_ciphertext = cipher().encrypt(updated_token.encode()).decode()
            if identity.get('username'):
                row.remote_username = str(identity['username'])[:254]
            if identity.get('fullname'):
                row.display_name = str(identity['fullname'])[:200]
            details = json.loads(row.details_json or '{}')
            if uploads is not None:
                details['uploads'] = uploads.state()
            if hasattr(client, 'capabilities'):
                details['capabilities'] = client.capabilities
            row.details_json = json.dumps(details)
            if isinstance(client, CalendarClient) and client.not_modified:
                row.last_sync_at = utc_now()
                row.next_sync_at = utc_now() + sync_delay(uid, calendar=True)
                row.lease_until, row.error, row.sync_failures = None, None, 0
                db.session.commit()
                continue
            first = row.last_sync_at is None
            preferences = db.session.get(UserSettings, uid)
            from .sharing import origin_key
            keys=list(dict.fromkeys(item['source_key'] for item in rows))
            existing = existing_activities(uid, keys)
            subs=list(db.session.scalars(select(PushSubscription.id).where(PushSubscription.user_id==uid))) if preferences and preferences.push_enabled else []
            added = []
            new_uploads = []
            for item in rows:
                item = dict(item)
                submitted = item.pop('submission_state', None)
                identity = item.pop('_origin_key', None)
                item['origin_key'] = identity or origin_key(row, item['source_key'])
                item['link_key'] = module_link_key(item['url'], item['kind'])
                activity = existing.get(item['source_key'])
                if activity:
                    for key, value in item.items():
                        setattr(activity, key, value)
                    if submitted is not None:
                        if submitted:
                            activity.submitted_at = activity.submitted_at or now
                            activity.completed_at = activity.completed_at or now
                        else:
                            if activity.submitted_at:
                                from .sharing import clear_linked_completions
                                clear_linked_completions(activity, uid)
                                activity.completed_at = None
                            activity.submitted_at = None
                    continue
                silent = first or (uploads is not None and item['source_key'] in uploads.silent)
                activity = MoodleActivity(user_id=uid, **item, notified=not silent and row.notify)
                if submitted:
                    activity.submitted_at = activity.completed_at = now
                    activity.notified = False
                db.session.add(activity)
                existing[activity.source_key]=activity
                added.append(activity)
                if uploads is not None and activity.kind == 'material' and not silent:
                    new_uploads.append(activity)
            db.session.flush()
            db.session.add_all(MoodlePush(activity_id=a.id,subscription_id=sid) for a in added if a.notified for sid in subs)
            course_keys = [item['source_key'] for item in rows if item['kind'] == 'course']
            removed_filter = (MoodleActivity.user_id == uid,
                MoodleActivity.kind == 'course', MoodleActivity.source_key.not_in(course_keys))
            removed = select(MoodleActivity.id).where(*removed_filter)
            db.session.execute(db.delete(MoodlePush).where(MoodlePush.activity_id.in_(removed)))
            db.session.execute(db.delete(MoodleActivity).where(*removed_filter))
            if isinstance(client, CalendarClient):
                # A successful feed snapshot can remove cancelled/expired personal events.
                # Disappearance never means an assignment was submitted.
                active_keys = [item['source_key'] for item in rows if item['kind'] != 'course']
                stale_filter = (MoodleActivity.user_id == uid,
                    MoodleActivity.source_key.startswith('ical:'), MoodleActivity.source_key.not_in(active_keys))
                stale_ids = select(MoodleActivity.id).where(*stale_filter)
                db.session.execute(db.delete(MoodlePush).where(MoodlePush.activity_id.in_(stale_ids)))
                db.session.execute(db.delete(MoodleActivity).where(*stale_filter))
            if isinstance(client, WebClient):
                # Only reconcile after a complete successful timeline fetch.
                # An absent item may have been submitted, hidden or removed;
                # it is no longer pending, rather than assumed completed.
                pending_keys = [item['source_key'] for item in rows if item['source_key'].startswith('web-event:')]
                absent_filter = (MoodleActivity.user_id == uid,
                    MoodleActivity.source_key.startswith('web-event:'), MoodleActivity.kind != 'assignment', MoodleActivity.completed_at.is_(None), MoodleActivity.source_key.not_in(pending_keys))
                absent = select(MoodleActivity.id).where(*absent_filter)
                db.session.execute(db.delete(MoodlePush).where(MoodlePush.activity_id.in_(absent)))
                db.session.execute(db.delete(MoodleActivity).where(*absent_filter))
            from .sharing import share_course_updates
            recipients = share_course_updates(uid, rows, row, new_uploads)
            row.last_sync_at, row.next_sync_at = utc_now(), utc_now() + sync_delay(uid, calendar=calendar)
            row.lease_until, row.error, row.sync_failures = None, None, 0
            db.session.commit()
            for recipient in recipients | {uid}:
                socketio.emit('notifications:changed', {}, to=f'user:{recipient}')
        except Exception as error:
            db.session.rollback()
            row = db.session.get(MoodleConnection, uid, with_for_update=True)
            if row and row.token_ciphertext == encrypted:
                row.error = str(error)[:500] if isinstance(error, MoodleError) else 'Synchronization failed. Check the token, encryption key and Moodle service permissions.'
                row.sync_failures = (row.sync_failures or 0) + 1
                row.next_sync_at, row.lease_until = utc_now() + sync_delay(uid, failures=row.sync_failures), None
                db.session.commit()


def generate_deadline_reminders(now=None):
    from ..notifications.deadline_schedule import stages, window
    from sqlalchemy.exc import IntegrityError
    now = now or utc_now()
    query = (select(MoodleActivity, UserSettings, PushSubscription.id)
             .join(UserSettings, UserSettings.user_id == MoodleActivity.user_id)
             .join(MoodleConnection, MoodleConnection.user_id == MoodleActivity.user_id)
             .join(PushSubscription, PushSubscription.user_id == MoodleActivity.user_id)
             .where(MoodleActivity.completed_at.is_(None),
                    MoodleActivity.due_at > now - timedelta(days=1),
                    MoodleActivity.due_at <= now + timedelta(days=7),
                    UserSettings.notifications_enabled.is_(True),
                    UserSettings.push_enabled.is_(True),
                    MoodleConnection.enabled.is_(True), MoodleConnection.notify.is_(True)))
    candidates = []
    for activity, settings, subscription_id in db.session.execute(query):
        for kind, _ in stages(settings):
            start, end = window(kind, activity.due_at, settings)
            if start <= now < end:
                key = f'{kind}:{activity.due_at.isoformat()}'
                candidates.append((activity.id, subscription_id, key))

    identity = tuple_(MoodlePush.activity_id, MoodlePush.subscription_id, MoodlePush.event_key)
    for start in range(0, len(candidates), 500):
        batch = candidates[start:start + 500]
        existing = set(db.session.execute(
            select(MoodlePush.activity_id, MoodlePush.subscription_id, MoodlePush.event_key)
            .where(identity.in_(batch))))
        for activity_id, subscription_id, key in batch:
            if (activity_id, subscription_id, key) in existing:
                continue
            try:
                with db.session.begin_nested():
                    db.session.add(MoodlePush(activity_id=activity_id, subscription_id=subscription_id, event_key=key))
                    db.session.flush()
            except IntegrityError:
                pass
    db.session.commit()


def deliver_push(now=None, sender=None):
    if not push_configured():
        return 0
    from ..notifications.routes import valid_endpoint
    now, sender = now or utc_now(), sender or webpush
    ids = db.session.scalars(select(MoodlePush.id).where(MoodlePush.sent_at.is_(None),
        MoodlePush.available_at <= now, MoodlePush.attempts < 5).order_by(MoodlePush.id).limit(25)).all()
    sent = 0
    for job_id in ids:
        claim = db.session.execute(db.update(MoodlePush).where(MoodlePush.id == job_id,
            MoodlePush.sent_at.is_(None), MoodlePush.available_at <= now, MoodlePush.attempts < 5)
            .values(attempts=MoodlePush.attempts + 1, available_at=now + timedelta(minutes=5)))
        db.session.commit()
        if claim.rowcount != 1:
            continue
        job = db.session.get(MoodlePush, job_id, populate_existing=True)
        if not job:
            continue
        activity = db.session.get(MoodleActivity, job.activity_id)
        sub = db.session.get(PushSubscription, job.subscription_id)
        connection = db.session.get(MoodleConnection, activity.user_id) if activity else None
        settings = db.session.get(UserSettings, activity.user_id) if activity else None
        if not activity or not sub or sub.user_id != activity.user_id or not connection or not connection.notify or not settings or not settings.push_enabled or not settings.notifications_enabled:
            job.sent_at = now
            db.session.commit()
            continue
        reminder_kind = None
        if job.event_key != 'activity':
            from ..notifications.deadline_schedule import window
            reminder_kind, _, snapshot = job.event_key.partition(':')
            timing = window(reminder_kind, activity.due_at, settings) if activity.due_at else None
            if (activity.completed_at or not activity.due_at or snapshot != activity.due_at.isoformat() or
                    timing is None or now >= timing[1]):
                job.sent_at = now
                db.session.commit()
                continue
            if now < timing[0]:
                job.available_at = timing[0]
                job.attempts -= 1
                db.session.commit()
                continue
        try:
            valid_endpoint(sub.endpoint)
            sender(subscription_info={'endpoint': sub.endpoint, 'keys': {'p256dh': sub.p256dh, 'auth': sub.auth}},
                   data=json.dumps({'title': ({'due':'Deadline reminder','due15':'Due in 15 minutes','due_now':'Deadline reached'}.get(reminder_kind, activity.title)), 'body': (activity.title + '\n' if reminder_kind else '') + f'Moellim · {activity.course}',
                     'url': f'/dashboard/moellim?activity={activity.id}', 'tag': f'moodle-{activity.id}-{job.event_key}'}),
                   vapid_private_key=current_app.config['VAPID_PRIVATE_KEY'],
                   vapid_claims={'sub': current_app.config['VAPID_SUBJECT']}, ttl=max(1, min(3600, int((timing[1]-now).total_seconds()))) if reminder_kind else 3600, timeout=5)
            job.sent_at = now
            sent += 1
        except WebPushException as error:
            status = getattr(getattr(error, 'response', None), 'status_code', None)
            if status in (404, 410):
                job.sent_at = now
        except Exception:
            pass
        db.session.commit()
    return sent
