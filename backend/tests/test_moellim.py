import json
from datetime import timedelta
from unittest.mock import patch, Mock
from cryptography.fernet import Fernet
from sqlalchemy import select, func
import test_messaging as fixtures
from app.extensions import db
from app.models.messaging import utc_now
from app.models.notifications import UserSettings, PushSubscription
from app.moellim.models import MoodleConnection, MoodleActivity, MoodlePush
from app.moellim.worker import synchronize_due, deliver_push
from app.moellim.client import MoodleError


class MoellimTest(fixtures.MessagingTest):
    def setUp(self):
        super().setUp()
        self.app.config['MOODLE_TOKEN_KEY'] = Fernet.generate_key().decode()
        self.token_value = 'a' * 32
        self.info = {'userid': 42, 'fullname': 'Moodle Student'}
        self.item = {'source_key': 'assign:8', 'kind': 'assignment', 'title': 'Report', 'course': 'Software Engineering',
                     'description': 'Submit your work', 'url': 'https://moellim.riphah.edu.pk/mod/assign/view.php?id=8',
                     'due_at': utc_now() + timedelta(days=2)}

    def connect_moodle(self):
        with patch('app.moellim.Client.call', return_value=self.info):
            return self.write('/api/moellim/connection', {'token': self.token_value})

    def sync(self, rows):
        connection = db.session.get(MoodleConnection, 1)
        connection.next_sync_at = utc_now() - timedelta(seconds=1)
        db.session.commit()
        with patch('app.moellim.worker.Client.activities', return_value=rows):
            synchronize_due()

    def test_encryption_private_api_credentials_and_disconnect(self):
        self.assertEqual(self.connect_moodle().status_code, 201)
        row = db.session.get(MoodleConnection, 1)
        self.assertNotIn(self.token_value, row.token_ciphertext)
        self.assertEqual(Fernet(self.app.config['MOODLE_TOKEN_KEY']).decrypt(row.token_ciphertext.encode()).decode(), self.token_value)
        self.assertNotIn(self.token_value, json.dumps(self.client.get('/api/moellim').json))
        self.sync([self.item])
        self.sign_in(2)
        self.assertEqual(self.client.get('/api/moellim').json['activities'], [])
        self.sign_in(1)
        self.assertEqual(self.write('/api/moellim/connection', {}, 'DELETE').status_code, 200)
        self.assertIsNone(db.session.get(MoodleConnection, 1))
        self.assertEqual(db.session.scalar(select(func.count()).select_from(MoodleActivity)), 0)
        with patch('app.moellim.token_from_credentials', return_value=self.token_value) as exchange, patch('app.moellim.Client.call', return_value=self.info):
            self.assertEqual(self.write('/api/moellim/connection', {'username': 'student', 'password': 'private password'}).status_code, 201)
            exchange.assert_called_once_with('student', 'private password')
        self.assertNotIn('private password', db.session.get(MoodleConnection, 1).token_ciphertext)

    def test_baseline_dedup_updates_new_notifications_and_push_retry(self):
        self.connect_moodle()
        db.session.add(UserSettings(user_id=1, push_enabled=True))
        sub = PushSubscription(user_id=1, endpoint_hash='x', endpoint='https://fcm.googleapis.com/fcm/send/test', p256dh='key', auth='auth')
        db.session.add(sub)
        db.session.commit()
        self.sync([self.item])
        self.assertEqual(self.client.get('/api/moellim/notifications').json['unread'], 0)
        changed = {**self.item, 'title': 'Updated report'}
        new = {**self.item, 'source_key': 'quiz:9', 'kind': 'quiz', 'title': 'Quiz'}
        self.sync([changed, new])
        self.sync([changed, new])
        self.assertEqual(db.session.scalar(select(func.count()).select_from(MoodleActivity)), 2)
        inbox = self.client.get('/api/moellim/notifications').json
        self.assertEqual(inbox['unread'], 1)
        self.assertEqual(db.session.scalar(select(func.count()).select_from(MoodlePush)), 1)
        self.app.config.update(VAPID_PRIVATE_KEY='test', VAPID_PUBLIC_KEY='test', VAPID_SUBJECT='mailto:test@example.com')
        sender = Mock(side_effect=RuntimeError('network failed'))
        self.assertEqual(deliver_push(sender=sender), 0)
        job = db.session.scalar(select(MoodlePush))
        self.assertIsNone(job.sent_at)
        sender.side_effect = None
        self.assertEqual(deliver_push(now=utc_now()+timedelta(minutes=6), sender=sender), 1)
        self.assertIn('/dashboard/moellim?', sender.call_args.kwargs['data'])
        self.assertEqual(deliver_push(sender=sender), 0)
        self.write('/api/moellim/notifications/read', {'id': inbox['notifications'][0]['id']})
        self.assertEqual(self.client.get('/api/moellim/notifications').json['unread'], 0)

    def test_failed_sync_pause_and_lease(self):
        self.connect_moodle()
        with patch('app.moellim.worker.Client.activities', side_effect=MoodleError('Permission missing')):
            synchronize_due()
        row = db.session.get(MoodleConnection, 1)
        self.assertEqual(row.error, 'Permission missing')
        self.assertIsNone(row.last_sync_at)
        self.assertIsNone(row.lease_until)
        self.write('/api/moellim/connection', {'enabled': False}, 'PATCH')
        with patch('app.moellim.worker.Client.activities') as fetch:
            synchronize_due(now=utc_now()+timedelta(days=1))
            fetch.assert_not_called()
        row.enabled = True
        row.next_sync_at = utc_now()-timedelta(seconds=1)
        row.lease_until = utc_now()+timedelta(minutes=10)
        db.session.commit()
        with patch('app.moellim.worker.Client.activities') as fetch:
            synchronize_due()
            fetch.assert_not_called()

    def test_client_normalizes_accessible_course_sources(self):
        from app.moellim.client import Client
        functions = ['core_enrol_get_users_courses','core_course_get_contents','mod_assign_get_assignments',
                     'mod_quiz_get_quizzes_by_courses','mod_forum_get_course_forums',
                     'mod_forum_get_forum_discussions','core_calendar_get_calendar_events']
        responses = {
            'core_webservice_get_site_info': {'functions': [{'name': name} for name in functions]},
            'core_enrol_get_users_courses': [{'id': 2, 'fullname': 'Course'}],
            'core_course_get_contents': [{'modules': [{'id': 30, 'modname': 'resource', 'name': 'Notes', 'description': '<b>Read</b>'}]}],
            'mod_assign_get_assignments': {'courses': [{'id': 2, 'assignments': [{'id': 8, 'cmid': 20, 'name': 'Report', 'duedate': 1800000000}]}]},
            'mod_quiz_get_quizzes_by_courses': {'quizzes': [{'id': 9, 'course': 2, 'coursemodule': 21, 'name': 'Quiz', 'timeclose': 1800000000}]},
            'mod_forum_get_course_forums': [{'id': 3, 'course': 2, 'type': 'news'}],
            'mod_forum_get_forum_discussions': {'discussions': [{'discussion': 4, 'name': 'Notice', 'message': '<p>Hello</p>'}]},
            'core_calendar_get_calendar_events': {'events': [{'id': 5, 'courseid': 2, 'name': 'Due', 'timestart': 1800000000}]},
        }
        with patch.object(Client, 'call', side_effect=lambda name, **params: responses[name]):
            rows = Client(self.token_value).activities(42)
        self.assertEqual({row['kind'] for row in rows}, {'course','assignment','quiz','announcement','activity','deadline'})
        self.assertEqual(next(row['description'] for row in rows if row['kind']=='announcement'), 'Hello')
        self.assertTrue(all(row['url'].startswith('https://moellim.riphah.edu.pk/') for row in rows))

    def test_disabled_mobile_service_stops_before_credentials_are_sent(self):
        from app.moellim.client import token_from_credentials
        with patch('app.moellim.client.post', return_value=[{'error': False, 'data': {'enablemobilewebservice': 0}}]) as request:
            with self.assertRaisesRegex(MoodleError, 'disabled its mobile API service'):
                token_from_credentials('student', 'secret-password')
            self.assertEqual(request.call_count, 1)
            self.assertNotIn('secret-password', str(request.call_args))

    def test_enabled_or_custom_service_exchanges_credentials(self):
        from app.moellim.client import token_from_credentials
        with patch('app.moellim.client.post', side_effect=[{'unsupported': True}, {'token': self.token_value}]):
            self.assertEqual(token_from_credentials('student', 'secret-password'), self.token_value)
        self.app.config['MOODLE_SERVICE'] = 'university_service'
        with patch('app.moellim.client.post', return_value={'token': self.token_value}) as request:
            self.assertEqual(token_from_credentials('student', 'secret-password'), self.token_value)
            self.assertEqual(request.call_args.args[1]['service'], 'university_service')

    def test_upstream_errors_are_specific_without_echoing_secrets(self):
        from app.moellim.client import post
        for code, expected in [('invalidlogin', 'username and password'), ('invalidtoken', 'invalid or has expired'),
                               ('servicenotavailable', 'disabled the requested API service'), ('unknown', 'university LMS administrator')]:
            response = Mock(status_code=200, content=b'json')
            response.json.return_value = {'errorcode': code, 'error': 'secret-password token=' + self.token_value}
            with patch('app.moellim.client.requests.post', return_value=response):
                with self.assertRaises(MoodleError) as caught:
                    post('/login/token.php', {'password': 'secret-password'})
                self.assertIn(expected, str(caught.exception))
                self.assertNotIn('secret-password', str(caught.exception))
                self.assertNotIn(self.token_value, str(caught.exception))
