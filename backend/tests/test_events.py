import base64
import hashlib
import json
import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import Mock
from flask_migrate import downgrade, upgrade
from sqlalchemy import select, text, func
from pywebpush import WebPushException
import test_messaging as fixtures
from app.extensions import db, socketio
from app.models import RoomMember
from app.models.events import RoomEvent
from app.models.notifications import EventNotification, UserSettings, PushSubscription, PushDelivery
from app.notifications.services import generate_due, deliver_push


class EventsTest(unittest.TestCase):
    tearDown = fixtures.MessagingTest.tearDown
    sign_in = fixtures.MessagingTest.sign_in
    headers = fixtures.MessagingTest.headers
    write = fixtures.MessagingTest.write
    settings = fixtures.MessagingTest.settings
    def setUp(self):
        fixtures.MessagingTest.setUp(self)
        self.now = datetime.now(timezone.utc).replace(tzinfo=None, microsecond=0)
    def create(self, **extra):
        return self.write('/api/events', {'roomToken':self.token, 'title':'Sprint planning', 'description':'Bring notes',
            'startsAt':(self.now + timedelta(hours=3)).isoformat()+'Z', 'durationMinutes':45, **extra})
    def make_due(self, event_id, minutes=60):
        event=db.session.get(RoomEvent,event_id)
        event.starts_at=self.now+timedelta(minutes=minutes)
        event.created_at=self.now-timedelta(days=10)
        for member in db.session.scalars(select(RoomMember)):
            member.joined_at=self.now-timedelta(days=10)
        db.session.commit()
    def subscribe(self):
        return self.write('/api/notifications/subscriptions', {'endpoint':'https://fcm.googleapis.com/fcm/send/qa',
            'keys':{'p256dh':base64.urlsafe_b64encode(b'\x04'+b'x'*64).decode().rstrip('='),'auth':base64.urlsafe_b64encode(b'x'*16).decode().rstrip('=')}})

    def test_create_list_edit_cancel_and_room_permissions(self):
        self.sign_in(2)
        created=self.create()
        self.assertEqual(created.status_code,201,created.json)
        event=created.json
        self.assertEqual(event['creatorName'],'Member')
        self.assertEqual(len(self.client.get('/api/events').json['events']),1)
        self.sign_in(3)
        self.assertEqual(self.client.get('/api/events').json['events'],[])
        self.assertEqual(self.write('/api/events/'+str(event['id']),{'title':'No access'},'PATCH').status_code,404)
        self.sign_in(1)
        self.assertEqual(self.write('/api/events/'+str(event['id']),{'title':'Updated'},'PATCH').status_code,200)
        self.settings(eventCreationMode='admins')
        self.sign_in(2)
        self.assertEqual(self.create().status_code,403)
        self.assertEqual(self.write('/api/events/'+str(event['id']),{},'DELETE').status_code,200)
        self.assertEqual(self.client.get('/api/events').json['events'],[])

    def test_validation_timezone_and_pagination(self):
        for extra in [{'title':' '},{'startsAt':'2026-01-01T10:00:00'}, {'startsAt':'invalid'}, {'durationMinutes':True}, {'durationMinutes':0}, {'reminderMinutes':-1}]:
            self.assertEqual(self.create(**extra).status_code,400,extra)
        value=(self.now+timedelta(days=2)).replace(tzinfo=timezone(timedelta(hours=5)))
        created=self.create(startsAt=value.isoformat()).json
        expected=value.astimezone(timezone.utc).replace(tzinfo=None).isoformat()+'Z'
        self.assertEqual(created['startsAt'],expected)
        for i in range(3): self.create(title=f'Event {i}')
        first=self.client.get('/api/events?limit=2').json
        self.assertEqual(first['nextOffset'],2)
        second=self.client.get('/api/events?limit=2&offset=2').json
        self.assertFalse(set(e['id'] for e in first['events']) & set(e['id'] for e in second['events']))
        self.assertEqual(self.client.get('/api/events?limit=0').status_code,400)
        self.assertEqual(self.client.post('/api/events',json={}).status_code,400)

    def test_profile_and_settings_are_private_and_persistent(self):
        result=self.write('/api/account/profile', {'name':'  Hanan  ','bio':'Building Compose'}, 'PATCH')
        self.assertEqual(result.json['user']['name'],'Hanan')
        self.assertEqual(result.json['user']['roomCount'],1)
        self.write('/api/account/settings',{'timezone':'Asia/Karachi','notificationsEnabled':False,'reminderMinutes':120},'PATCH')
        db.session.remove()
        result=self.client.get('/api/account').json
        self.assertEqual(result['settings']['timezone'],'Asia/Karachi')
        self.assertFalse(result['settings']['notificationsEnabled'])
        self.assertEqual(result['user']['bio'],'Building Compose')
        self.assertEqual(self.write('/api/account/settings',{'timezone':'Invalid/Time'},'PATCH').status_code,400)
        self.assertEqual(self.write('/api/account/settings',{'notificationsEnabled':'yes'},'PATCH').status_code,400)
        self.sign_in(2)
        self.assertEqual(self.client.get('/api/account').json['user']['name'],'Member')
        self.sign_in(None)
        self.assertEqual(self.client.get('/api/account').status_code,401)

    def test_hour_notice_for_all_and_extra_only_for_opted_in(self):
        event_id=self.create().json['id']; self.make_due(event_id,30)
        db.session.add(UserSettings(user_id=2,notifications_enabled=False,reminder_minutes=15))
        db.session.commit()
        self.assertEqual(generate_due(self.now),5) # 3 hour notices + owner/admin extra 30-minute notices.
        self.assertEqual(generate_due(self.now),0)
        rows=db.session.scalars(select(EventNotification)).all()
        self.assertEqual(len([row for row in rows if row.kind=='hour']),3)
        self.assertFalse(any(row.user_id==2 and row.kind=='personal' for row in rows))
        self.sign_in(2)
        inbox=self.client.get('/api/notifications').json
        self.assertEqual(inbox['unread'],1)
        self.write('/api/notifications/read',{'all':True})
        self.assertEqual(self.client.get('/api/notifications').json['unread'],0)

    def test_exact_boundaries_override_and_one_hour_deduplication(self):
        event_id=self.create(reminderMinutes=15).json['id']; self.make_due(event_id,61)
        self.assertEqual(generate_due(self.now),0)
        self.assertEqual(generate_due(self.now+timedelta(minutes=1)),3)
        self.assertEqual(generate_due(self.now+timedelta(minutes=46)),3) # owner 15-min, other two default30-min.
        personal=db.session.scalars(select(EventNotification).where(EventNotification.kind=='personal')).all()
        self.assertEqual(len(personal),3)
        self.sign_in(2)
        self.write(f'/api/events/{event_id}/reminder',{'minutes':60},'PUT')
        self.assertEqual(generate_due(self.now+timedelta(minutes=47)),0)

    def test_reschedule_cancel_and_membership_remove_stale_alerts(self):
        event_id=self.create().json['id']; self.make_due(event_id,60); generate_due(self.now)
        self.assertEqual(self.client.get('/api/notifications').json['unread'],1)
        self.write('/api/events/'+str(event_id),{'startsAt':(self.now+timedelta(days=2)).isoformat()+'Z'},'PATCH')
        self.assertEqual(self.client.get('/api/notifications').json['notifications'],[])
        self.make_due(event_id,60); generate_due(self.now)
        self.assertEqual(self.client.get('/api/notifications').json['unread'],1)
        self.sign_in(2)
        db.session.delete(db.session.get(RoomMember,(self.room_id,2))); db.session.commit()
        self.assertEqual(self.client.get('/api/notifications').json['notifications'],[])
        self.sign_in(1)
        self.write('/api/events/'+str(event_id),{},'DELETE')
        self.assertEqual(self.client.get('/api/notifications').json['notifications'],[])

    def test_push_subscription_validation_send_retry_and_optout(self):
        self.assertEqual(self.write('/api/notifications/subscriptions',{'endpoint':'https://127.0.0.1/private','keys':{}}).status_code,400)
        self.assertEqual(self.subscribe().status_code,201)
        self.write('/api/account/settings',{'pushEnabled':True,'timezone':'Asia/Karachi'},'PATCH')
        self.app.config.update(VAPID_PRIVATE_KEY='test-private',VAPID_SUBJECT='mailto:qa@example.com')
        event_id=self.create().json['id']; self.make_due(event_id,60); generate_due(self.now)
        sender=Mock(side_effect=WebPushException('Transient error'))
        self.assertEqual(deliver_push(self.now,sender),0)
        self.assertEqual(sender.call_count,1)
        success=Mock()
        self.assertEqual(deliver_push(self.now+timedelta(seconds=1),success),0)
        self.assertEqual(deliver_push(self.now+timedelta(minutes=2),success),1)
        self.assertEqual(deliver_push(self.now+timedelta(minutes=3),success),0)
        self.assertEqual(success.call_count,1)
        payload=json.loads(success.call_args.kwargs['data'])
        self.assertEqual(payload['url'],f'/dashboard/events?event={event_id}')
        self.assertIn('PKT',payload['body'])
        self.write('/api/account/settings',{'notificationsEnabled':False},'PATCH')
        self.make_due(event_id,10); generate_due(self.now)
        self.assertEqual(deliver_push(self.now+timedelta(minutes=4),success),0)

    def test_shared_browser_rebind_and_logout_clear_delivery(self):
        self.subscribe()
        self.sign_in(2)
        self.assertEqual(self.subscribe().status_code,201)
        subscription=db.session.scalar(select(PushSubscription))
        self.assertEqual(subscription.user_id,2)
        self.assertEqual(self.write('/api/auth/logout',{'endpoint':subscription.endpoint}).status_code,200)
        self.assertEqual(db.session.scalar(select(func.count()).select_from(PushSubscription)),0)

    def test_user_socket_only_receives_invalidations(self):
        sock=socketio.test_client(self.app,flask_test_client=self.client,auth={'csrfToken':self.headers()['X-CSRFToken']})
        self.create()
        messages=sock.get_received()
        self.assertTrue(any(item['name']=='events:changed' for item in messages))
        self.assertTrue(all(item['args']==[{}] for item in messages if item['name']=='events:changed'))
        sock.disconnect()

    def test_migration_backfill_preserves_existing_users_and_rooms(self):
        downgrade(directory=self.migrations,revision='d84b1029c315')
        upgrade(directory=self.migrations)
        db.session.expire_all()
        self.assertEqual(self.client.get('/api/account').json['user']['bio'],'')
        self.assertEqual(self.client.get(self.base+'/workspace').json['room']['settings']['eventCreationMode'],'all')

    def test_push_keys_are_usable_and_no_stale_push_after_cancel(self):
        from py_vapid import Vapid
        result=self.app.test_cli_runner().invoke(args=['generate-push-keys'])
        self.assertEqual(result.exit_code,0)
        keys=dict(line.split('=',1) for line in result.output.strip().splitlines())
        self.assertIsNotNone(Vapid.from_string(keys['VAPID_PRIVATE_KEY']))
        self.assertEqual(len(base64.urlsafe_b64decode(keys['VAPID_PUBLIC_KEY']+'=')),65)
        event_id=self.create().json['id']; self.make_due(event_id,60); generate_due(self.now)
        self.subscribe(); self.write('/api/account/settings',{'pushEnabled':True},'PATCH')
        self.app.config.update(VAPID_PRIVATE_KEY='test',VAPID_SUBJECT='mailto:test@example.com')
        self.write('/api/events/'+str(event_id),{},'DELETE')
        sender=Mock()
        self.assertEqual(deliver_push(self.now,sender),0)
        sender.assert_not_called()

    def test_notification_link_resolves_past_event_outside_list_and_checks_access(self):
        event_id=self.create().json['id']
        row=db.session.get(RoomEvent,event_id)
        row.starts_at=self.now-timedelta(days=1)
        db.session.commit()
        data=self.client.get(f'/api/events?limit=1&focus={event_id}').json
        self.assertEqual(data['events'],[])
        self.assertEqual(data['focusedEvent']['id'],event_id)
        self.assertTrue(data['focusedEvent']['isPast'])
        self.sign_in(3)
        self.assertIsNone(self.client.get(f'/api/events?focus={event_id}').json['focusedEvent'])
        self.assertEqual(self.client.get('/api/events?focus=invalid').status_code,400)
