import unittest
from datetime import timedelta
from flask_migrate import downgrade, upgrade
from sqlalchemy import select, inspect
from app.extensions import db
from app.models import RoomAlert
from app.models.messaging import utc_now
from app.models.events import RoomEvent
from app.models.notifications import EventNotification
from app.moellim.models import MoodleActivity
from app.notifications.room_alerts import enqueue
import test_messaging as fixtures


class NotificationDismissalTest(unittest.TestCase):
    setUp = fixtures.MessagingTest.setUp
    tearDown = fixtures.MessagingTest.tearDown
    sign_in = fixtures.MessagingTest.sign_in
    headers = fixtures.MessagingTest.headers
    write = fixtures.MessagingTest.write

    def alert(self, user=1, key='first', group='chat:1'):
        row = RoomAlert(room_id=self.room_id, user_id=user, event_key=key, group_key=group,
                        title='A new message', kind='message', source={'kind': 'room', 'id': self.room_id})
        db.session.add(row); db.session.commit()
        return row

    def dismiss(self, ident):
        return self.write('/api/notifications/dismiss', {'id': ident})

    def test_group_dismissal_persists_and_new_activity_can_appear(self):
        old = self.alert(key='old'); current = self.alert(key='current')
        newer = self.alert(key='newer'); unrelated = self.alert(key='other', group='chat:2')
        result = self.dismiss(-current.id)
        self.assertEqual(result.status_code, 200, result.json)
        db.session.expire_all()
        self.assertIsNotNone(db.session.get(RoomAlert, old.id).dismissed_at)
        self.assertIsNone(db.session.get(RoomAlert, newer.id).dismissed_at)
        inbox = self.client.get('/api/notifications/room-activity').json
        self.assertEqual({r['id'] for r in inbox['notifications']}, {-newer.id, -unrelated.id})
        self.assertEqual(inbox['unread'], 2)
        self.assertFalse(enqueue(self.room_id, 1, 'current', 'message', 'chat:1', 'same', {'kind': 'room', 'id': self.room_id}))
        db.session.commit()
        self.assertEqual(self.dismiss(-current.id).status_code, 200)

    def test_dismissal_cannot_change_another_users_notifications(self):
        other = self.alert(user=2)
        self.assertEqual(self.dismiss(-other.id).status_code, 404)
        self.assertIsNone(db.session.get(RoomAlert, other.id).dismissed_at)
        for value in (True, 0, '1', 'moodle-no', 'moodle-0', 'moodle-' + '9' * 100, None):
            self.assertEqual(self.dismiss(value).status_code, 400, value)
        self.assertEqual(self.client.post('/api/notifications/dismiss', json={'id': -other.id}).status_code, 400)

    def test_event_and_university_dismissal_keep_source_data(self):
        event = RoomEvent(room_id=self.room_id, creator_id=1, title='Review', starts_at=utc_now()+timedelta(days=2))
        db.session.add(event); db.session.flush()
        notice = EventNotification(event_id=event.id, user_id=1, event_version=1, kind='hour')
        activity = MoodleActivity(user_id=1, source_key='assignment:1', kind='assignment', title='Homework',
            course='CS', description='', url='https://example.com', notified=True)
        db.session.add_all([notice,activity]); db.session.commit()
        self.assertEqual(self.dismiss(notice.id).status_code, 200)
        self.assertEqual(self.dismiss(f'moodle-{activity.id}').status_code, 200)
        self.assertEqual(self.client.get('/api/notifications').json['notifications'], [])
        self.assertEqual(self.client.get('/api/moellim/notifications').json['notifications'], [])
        self.assertEqual(self.client.get('/api/moellim/notifications').json['unread'], 0)
        self.assertIsNotNone(db.session.get(RoomEvent,event.id))
        self.assertIsNotNone(db.session.get(MoodleActivity,activity.id))

    def test_migration_round_trip(self):
        downgrade(directory=self.migrations, revision='b815d0c964a2')
        self.assertNotIn('dismissed_at', {c['name'] for c in inspect(db.engine).get_columns('room_alerts')})
        upgrade(directory=self.migrations)
        for table in ('room_alerts','event_notifications','moodle_activities'):
            self.assertIn('dismissed_at', {c['name'] for c in inspect(db.engine).get_columns(table)})
