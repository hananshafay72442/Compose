import json
import unittest
from datetime import timedelta
from unittest.mock import patch, Mock
from cryptography.fernet import Fernet
from sqlalchemy import select, func
import test_messaging as fixtures
from app.extensions import db
from app.models.messaging import utc_now
from app.models.deadlines import RoomDeadline
from app.moellim.client import MoodleError
from app.moellim.web import WebClient, PREFIX
from app.moellim.worker import synchronize_due
from app.moellim.models import MoodleActivity, MoodleConnection


class PendingWorkTest(unittest.TestCase):
    setUp = fixtures.MessagingTest.setUp
    tearDown = fixtures.MessagingTest.tearDown
    sign_in = fixtures.MessagingTest.sign_in
    headers = fixtures.MessagingTest.headers
    write = fixtures.MessagingTest.write
    settings = fixtures.MessagingTest.settings

    def event(self, id=1, **changes):
        return {'id': id, 'name': 'Assignment due', 'activityname': 'Report', 'modulename': 'assign',
                'instance': 81, 'eventtype': 'due', 'timestart': 1800000000, 'visible': 1,
                'course': {'fullname': 'Software Engineering'}, 'description': '<b>Submit</b>', **changes}

    def test_pending_ajax_pages_overdue_normalization_and_safe_links(self):
        web = WebClient()
        first = [self.event(id=n) for n in range(1,51)]
        second = [self.event(id=51, modulename='quiz', timestart=1600000000), self.event(id=52, eventtype='open')]
        responses = [Mock(json=lambda: [{'error': False, 'data': {'events': first, 'lastid': 50}}]),
                     Mock(json=lambda: [{'error': False, 'data': {'events': second, 'lastid': 52}}])]
        with patch.object(web, 'request', side_effect=responses) as request:
            rows = web.pending_work()
        self.assertEqual(len(rows), 51)
        self.assertEqual(rows[-1]['kind'], 'quiz')
        self.assertEqual(rows[-1]['due_at'].year, 2020)
        self.assertEqual(rows[0]['description'], 'Submit')
        self.assertEqual(rows[0]['url'], 'https://moellim.riphah.edu.pk/mod/assign/view.php?id=81')
        args = [call.kwargs['json'][0]['args'] for call in request.call_args_list]
        self.assertEqual(args[0]['timesortfrom'], 0)
        self.assertEqual(args[1]['aftereventid'], 50)
        with patch.object(web, 'request', return_value=Mock(json=lambda: [{'error': True}])):
            with self.assertRaisesRegex(MoodleError, 'Existing imports have been kept'):
                web.pending_work()
        web.close()

    def test_global_deadlines_merge_pagination_filters_and_privacy(self):
        earlier = utc_now() - timedelta(days=1)
        db.session.add(MoodleActivity(user_id=1, source_key='web-event:1', kind='assignment', title='University report',
            course='SE', description='', url='https://moellim.riphah.edu.pk/mod/assign/view.php?id=81', due_at=earlier))
        db.session.add(RoomDeadline(room_id=self.room_id, creator_id=1, title='Room deadline', description='', due_at=utc_now()+timedelta(days=1)))
        db.session.commit()
        page = self.client.get('/api/dashboard/deadlines?limit=1').json
        self.assertEqual(page['deadlines'][0]['title'], 'University report')
        self.assertFalse(page['deadlines'][0]['canEdit'])
        self.assertTrue(page['deadlines'][0]['overdue'])
        self.assertTrue(page['deadlines'][0]['id'].startswith('moodle-'))
        self.assertEqual(page['nextOffset'], 1)
        only_moellim = self.client.get('/api/dashboard/deadlines?source=moellim').json['deadlines']
        self.assertEqual([row['title'] for row in only_moellim], ['University report'])
        only_rooms = self.client.get('/api/dashboard/deadlines?source=room').json['deadlines']
        self.assertEqual([row['title'] for row in only_rooms], ['Room deadline'])
        self.assertEqual(self.client.get('/api/dashboard/deadlines?source=unknown').status_code, 400)
        page2 = self.client.get('/api/dashboard/deadlines?limit=1&offset=1').json
        self.assertEqual(page2['deadlines'][0]['title'], 'Room deadline')
        self.assertEqual(len(self.client.get(f'/api/dashboard/deadlines?roomId={self.room_id}').json['deadlines']), 1)
        self.assertEqual(self.client.get('/api/dashboard/deadlines?completed=true').json['deadlines'], [])
        self.assertEqual(self.client.get('/api/dashboard/overview').json['deadlines'][0]['title'], 'University report')
        self.sign_in(2)
        self.assertFalse(any(row['title']=='University report' for row in self.client.get('/api/dashboard/deadlines').json['deadlines']))

    def test_worker_reconciles_only_after_success_and_updates_dates(self):
        self.app.config['MOODLE_TOKEN_KEY'] = Fernet.generate_key().decode()
        secret = PREFIX + json.dumps({'sesskey': 'key', 'username': 'student', 'cookies': [
            {'name': 'MoodleSession', 'value': 'cookie', 'domain': 'moellim.riphah.edu.pk', 'path': '/'}]})
        db.session.add(MoodleConnection(user_id=1, remote_user_id=42, display_name='Student',
            token_ciphertext=Fernet(self.app.config['MOODLE_TOKEN_KEY']).encrypt(secret.encode()).decode()))
        db.session.commit()
        item = {'source_key': 'web-event:1', 'kind': 'assignment', 'title': 'Report', 'course': 'SE',
                'description': '', 'url': 'https://moellim.riphah.edu.pk/course/view.php?id=7', 'due_at': utc_now()}
        def sync(result=None, error=None):
            db.session.get(MoodleConnection,1).next_sync_at = utc_now(); db.session.commit()
            with patch.object(WebClient, 'courses', return_value=[]), patch.object(WebClient, 'pending_work', return_value=result, side_effect=error):
                synchronize_due()
        sync([item]); sync([{**item, 'due_at': item['due_at']+timedelta(days=1)}])
        self.assertEqual(db.session.scalar(select(func.count()).select_from(MoodleActivity)), 1)
        sync(error=MoodleError('Timeline unavailable'))
        self.assertEqual(db.session.scalar(select(func.count()).select_from(MoodleActivity)), 1)
        sync([])
        # Absence from the pending timeline alone is not submission evidence.
        self.assertEqual(db.session.scalar(select(func.count()).select_from(MoodleActivity)), 1)
        self.assertIsNone(db.session.scalar(select(MoodleActivity)).completed_at)

    def test_open_sync_is_private_due_only_and_respects_pause_and_lease(self):
        self.app.config['MOODLE_TOKEN_KEY'] = Fernet.generate_key().decode()
        encryption = Fernet(self.app.config['MOODLE_TOKEN_KEY'])
        for uid in (1, 2):
            db.session.add(MoodleConnection(user_id=uid, remote_user_id=40+uid, display_name='Student',
                token_ciphertext=encryption.encrypt(b'a'*32).decode(), next_sync_at=utc_now()-timedelta(minutes=1)))
        db.session.commit()
        with patch('app.moellim.worker.Client.activities', return_value=[]) as fetch:
            response = self.write('/api/moellim/sync', {})
            self.assertEqual(response.status_code, 200, response.json)
            fetch.assert_called_once_with(41)
            fetch.reset_mock()
            self.write('/api/moellim/sync', {})
            fetch.assert_not_called()
        self.assertIsNone(db.session.get(MoodleConnection,2).last_sync_at)
        row = db.session.get(MoodleConnection,1)
        row.next_sync_at = utc_now(); row.enabled = False; db.session.commit()
        with patch('app.moellim.worker.Client.activities') as fetch:
            self.write('/api/moellim/sync', {})
            fetch.assert_not_called()
            row.enabled = True; row.lease_until = utc_now()+timedelta(minutes=1); db.session.commit()
            self.write('/api/moellim/sync', {})
            fetch.assert_not_called()
        self.sign_in(None)
        self.assertEqual(self.write('/api/moellim/sync', {}).status_code, 401)
