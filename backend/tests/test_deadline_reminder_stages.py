import unittest
from datetime import timedelta
from sqlalchemy import select
from app.extensions import db
from app.models import RoomDeadline, RoomAlert, UserSettings, PushSubscription
from app.models.messaging import utc_now
from app.moellim.models import MoodleActivity, MoodleConnection
from app.moellim.worker import generate_deadline_reminders, deliver_push
from app.notifications.room_push import generate_offline_deadlines, deliver_room_push
import test_messaging as fixtures


class DeadlineStagesTest(unittest.TestCase):
    setUp = fixtures.MessagingTest.setUp
    tearDown = fixtures.MessagingTest.tearDown
    sign_in = fixtures.MessagingTest.sign_in
    headers = fixtures.MessagingTest.headers
    write = fixtures.MessagingTest.write

    def prepare(self, minutes=60):
        self.app.config.update(VAPID_PRIVATE_KEY='test', VAPID_PUBLIC_KEY='test', VAPID_SUBJECT='mailto:test@example.com')
        self.write('/api/account/settings', {'pushEnabled': True, 'deadlineReminderMinutes': minutes}, 'PATCH')
        db.session.add(PushSubscription(user_id=1, endpoint_hash='f'*64,
            endpoint='https://fcm.googleapis.com/fcm/send/stages', p256dh='test', auth='test'))
        now = utc_now()
        row = RoomDeadline(room_id=self.room_id, creator_id=1, title='Final report', due_at=now+timedelta(hours=2))
        db.session.add(row); db.session.commit()
        return row

    def test_personal_done_is_private_and_reversible_and_links_are_clickable(self):
        row = self.prepare()
        row.description = 'University · Moellim\nhttps://moellim.riphah.edu.pk/mod/assign/view.php?id=123'
        db.session.commit()
        root = f'/api/rooms/{self.room_id}/deadlines'
        path = root + f'/{row.id}/completion'
        self.sign_in(2)
        response = self.write(path, {'completed': True}, 'PUT')
        self.assertEqual(response.status_code, 200, response.json)
        self.assertTrue(response.json['completed'])
        self.assertTrue(response.json['url'].startswith('https://moellim.'))
        self.assertEqual(self.client.get(root).json['deadlines'], [])
        self.assertEqual(len(self.client.get(root+'?completed=true').json['deadlines']), 1)
        self.assertEqual(self.client.get('/api/dashboard/deadlines').json['deadlines'], [])
        self.sign_in(1)
        self.assertFalse(self.client.get(root).json['deadlines'][0]['completed'])
        self.sign_in(3)
        self.assertEqual(self.write(path, {'completed': True}, 'PUT').status_code, 404)
        self.sign_in(2)
        self.assertFalse(self.write(path, {'completed': False}, 'PUT').json['completed'])

    def test_custom_fifteen_and_due_pushes_once_even_without_open_browser(self):
        row = self.prepare()
        sent = []
        for minutes, expected in [(61, 0), (60, 1), (60, 0), (16, 0), (15, 1), (15, 0), (0, 1), (0, 0)]:
            tick = row.due_at - timedelta(minutes=minutes)
            generate_offline_deadlines(tick)
            self.assertEqual(deliver_room_push(now=tick, sender=lambda **kw:sent.append(kw)), expected)
        self.assertEqual(len(sent), 3)

    def test_event_gets_advance_notices_but_no_deadline_reached_alert(self):
        row = self.prepare()
        row.is_event = True
        db.session.commit()
        sent = []
        for minutes in [15, 0, -30]:
            tick = row.due_at - timedelta(minutes=minutes)
            generate_offline_deadlines(tick)
            deliver_room_push(now=tick, sender=lambda **kw: sent.append(kw))
        self.assertTrue(sent)
        self.assertTrue(all('Event reminder' in item['data'] for item in sent))
        self.assertFalse(db.session.scalar(select(RoomAlert).where(RoomAlert.kind == 'due_now')))

    def test_extra_alerts_can_be_disabled_and_matching_times_do_not_duplicate(self):
        row = self.prepare(15)
        tick = row.due_at - timedelta(minutes=15)
        generate_offline_deadlines(tick)
        self.assertEqual(deliver_room_push(now=tick, sender=lambda **kw:None), 1)
        self.write('/api/account/settings', {'deadlineDueEnabled': False, 'deadlineFifteenEnabled': False}, 'PATCH')
        generate_offline_deadlines(row.due_at)
        self.assertEqual(deliver_room_push(now=row.due_at, sender=lambda **kw:None), 0)
        self.assertFalse(self.client.get('/api/account').json['settings']['deadlineDueEnabled'])

    def test_done_suppresses_queued_reminders(self):
        row = self.prepare()
        tick = row.due_at - timedelta(minutes=60)
        generate_offline_deadlines(tick)
        self.write(f'/api/rooms/{self.room_id}/deadlines/{row.id}/completion', {'completed': True}, 'PUT')
        self.assertEqual(deliver_room_push(now=tick, sender=lambda **kw:self.fail('Completed work notified')), 0)

    def test_university_done_and_timed_pushes_are_per_account(self):
        row = self.prepare(0)
        db.session.add(MoodleConnection(user_id=1, token_ciphertext='unused', remote_user_id=1, display_name='Owner'))
        activity = MoodleActivity(user_id=1, source_key='assignment:1', kind='assignment', title='University task', course='SE', description='',
            url='https://moellim.riphah.edu.pk/mod/assign/view.php?id=1', due_at=row.due_at)
        db.session.add(activity); db.session.commit()
        tick = row.due_at-timedelta(minutes=15)
        generate_deadline_reminders(tick)
        sent=[]
        self.assertEqual(deliver_push(now=tick, sender=lambda **kw:sent.append(kw)), 1)
        generate_deadline_reminders(tick)
        self.assertEqual(deliver_push(now=tick, sender=lambda **kw:sent.append(kw)), 0)
        path=f'/api/moellim/activities/{activity.id}/completion'
        self.sign_in(2)
        self.assertEqual(self.write(path, {'completed':True}, 'PUT').status_code, 404)
        self.sign_in(1)
        self.assertEqual(self.write(path, {'completed':True}, 'PUT').status_code, 200)
        completed=self.client.get('/api/dashboard/deadlines?completed=true').json['deadlines']
        self.assertTrue(any(r['id']==f'moodle-{activity.id}' for r in completed))
        generate_deadline_reminders(row.due_at)
        self.assertEqual(deliver_push(now=row.due_at, sender=lambda **kw:sent.append(kw)), 0)
