import json
import unittest
from unittest.mock import patch, Mock
from cryptography.fernet import Fernet
import test_messaging as fixtures
from app.extensions import db
from app.moellim.client import MoodleAPIUnavailable, MoodleError
from app.moellim.models import MoodleConnection
from app.moellim.web import WebClient, PREFIX
from app.moellim.worker import synchronize_due
from app.models.messaging import utc_now


class WebSessionTest(unittest.TestCase):
    setUp = fixtures.MessagingTest.setUp
    tearDown = fixtures.MessagingTest.tearDown
    sign_in = fixtures.MessagingTest.sign_in
    headers = fixtures.MessagingTest.headers
    write = fixtures.MessagingTest.write
    settings = fixtures.MessagingTest.settings

    def test_login_form_ajax_and_trusted_links(self):
        web = WebClient()
        web.session.cookies.set('MoodleSession', 'private-cookie', domain='moellim.riphah.edu.pk', path='/')
        replies = [Mock(text="<input value='csrf' type='hidden' name='logintoken'>"), Mock(),
                   Mock(text='<span class="usertext">Student &amp; Name</span><script>{"sesskey": "secret", "userid": 42}</script>'),
                   Mock(json=lambda: [{'error': False, 'data': {'courses': [{'id': 7, 'fullname': '<b>Algorithms</b>', 'shortname': 'DS', 'viewurl': 'https://evil.example'}]}}])]
        with patch.object(web, 'request', side_effect=replies) as fetch:
            info, courses = web.login('student', 'not-stored')
        self.assertEqual(fetch.call_args_list[1].kwargs['data']['logintoken'], 'csrf')
        self.assertEqual(info['fullname'], 'Student & Name')
        self.assertEqual(courses[0]['url'], 'https://moellim.riphah.edu.pk/course/view.php?id=7')
        self.assertNotIn('not-stored', web.secret())
        restored = WebClient(web.secret())
        self.assertEqual(restored.session.cookies.get('MoodleSession'), 'private-cookie')
        restored.close(); web.close()

    def test_fallback_private_course_import_worker_and_expiry(self):
        self.app.config['MOODLE_TOKEN_KEY'] = Fernet.generate_key().decode()
        item = {'source_key': 'course:7', 'kind': 'course', 'title': 'Algorithms', 'course': 'DS', 'description': '',
                'url': 'https://moellim.riphah.edu.pk/course/view.php?id=7', 'due_at': None}
        secret = PREFIX + json.dumps({'sesskey': 'private-key', 'username': 'student', 'cookies': [{'name': 'MoodleSession', 'value': 'cookie', 'domain': 'moellim.riphah.edu.pk', 'path': '/'}]})
        with patch('app.moellim.token_from_credentials', side_effect=MoodleAPIUnavailable('API disabled')), \
             patch.object(WebClient, 'login', return_value=({'userid': 42, 'fullname': 'Student'}, [item])), \
             patch.object(WebClient, 'secret', return_value=secret):
            result = self.write('/api/moellim/connection', {'username': 'student', 'password': 'not-stored'})
        self.assertEqual(result.status_code, 201, result.json)
        status = self.client.get('/api/moellim').json
        self.assertEqual(status['authMethod'], 'web')
        self.assertEqual(len(status['courses']), 1)
        self.assertEqual(status['activities'], [])
        self.assertNotIn('private-key', json.dumps(status))
        row = db.session.get(MoodleConnection, 1)
        self.assertNotIn(secret, row.token_ciphertext)
        with patch.object(WebClient, 'courses', return_value=[item]), patch.object(WebClient, 'pending_work', return_value=[]), \
                patch.object(WebClient, 'request', return_value=Mock(json=lambda: [{'error': True}])):
            synchronize_due()
        self.assertEqual(len(self.client.get('/api/moellim').json['courses']), 1)
        self.assertIsNone(db.session.get(MoodleConnection, 1).error)
        self.assertIsNotNone(db.session.get(MoodleConnection, 1).last_sync_at)
        row.next_sync_at = utc_now(); db.session.commit()
        with patch.object(WebClient, 'courses', side_effect=MoodleError('Session expired; reconnect.')):
            synchronize_due()
        status = self.client.get('/api/moellim').json
        self.assertIn('reconnect', status['error'])
        self.assertEqual(len(status['courses']), 1)
        self.sign_in(2)
        self.assertEqual(self.client.get('/api/moellim').json['courses'], [])

    def test_bad_credentials_do_not_fallback_and_redirects_stay_on_host(self):
        self.app.config['MOODLE_TOKEN_KEY'] = Fernet.generate_key().decode()
        with patch('app.moellim.token_from_credentials', side_effect=MoodleError('Invalid login')), patch.object(WebClient, 'login') as login:
            self.assertEqual(self.write('/api/moellim/connection', {'username': 'student', 'password': 'wrong'}).status_code, 400)
            login.assert_not_called()
        web = WebClient()
        with patch.object(web.session, 'request', return_value=Mock(status_code=302, headers={'Location': 'https://external.example/login'})) as request:
            with self.assertRaisesRegex(MoodleError, 'external sign-in'):
                web.request('POST', '/login/index.php', data={'password': 'private'})
            self.assertEqual(request.call_count, 1)
        with patch.object(web, 'request', return_value=Mock(json=lambda: [{'error': True, 'exception': {'message': 'private-cookie'}}])):
            with self.assertRaisesRegex(MoodleError, 'expired') as caught:
                web.courses()
            self.assertNotIn('private-cookie', str(caught.exception))
        web.close()

    def test_profile_name_fallback_and_legacy_identity_refresh(self):
        web = WebClient()
        replies = [Mock(text='<input name="logintoken" value="csrf">'), Mock(),
                   Mock(text='<script>{"sesskey":"secret","userid":42}</script>'),
                   Mock(json=lambda: [{'error': False, 'data': {'courses': []}}]),
                   Mock(text='<div class="page-header-headings"><img src="x"/><h1><span>Hanan</span> Shafay</h1></div>')]
        with patch.object(web, 'request', side_effect=replies):
            info, courses = web.login('72442', 'not-retained')
        self.assertEqual(info['fullname'], 'Hanan Shafay')
        self.assertEqual(info['username'], '72442')
        self.app.config['MOODLE_TOKEN_KEY'] = Fernet.generate_key().decode()
        secret = PREFIX + json.dumps({'sesskey': 'private-key', 'username': '72442', 'cookies': [
            {'name': 'MoodleSession', 'value': 'private-cookie', 'domain': 'moellim.riphah.edu.pk', 'path': '/'}]})
        db.session.add(MoodleConnection(user_id=1, remote_user_id=42, display_name='72442',
            token_ciphertext=Fernet(self.app.config['MOODLE_TOKEN_KEY']).encrypt(secret.encode()).decode()))
        db.session.commit()
        with patch.object(WebClient, 'activities', return_value=[]), patch.object(WebClient, 'profile_name', return_value='Hanan Shafay'):
            synchronize_due()
        status = self.client.get('/api/moellim').json
        self.assertEqual(status['displayName'], 'Hanan Shafay')
        self.assertEqual(status['username'], '72442')
        self.assertNotIn('private-cookie', json.dumps(status))
        self.assertNotIn('private-key', json.dumps(status))
        web.close()


    def test_mobile_username_whitespace_is_removed_without_changing_password(self):
        self.app.config['MOODLE_TOKEN_KEY'] = Fernet.generate_key().decode()
        with patch('app.moellim.token_from_credentials', side_effect=MoodleError('Invalid login')) as token:
            result = self.write('/api/moellim/connection', {'username': ' 72442\u00a0', 'password': ' exact password '})
            self.assertEqual(result.status_code, 400)
            token.assert_called_once_with('72442', ' exact password ')

    def test_login_page_rejection_never_saves_guest_session(self):
        web = WebClient()
        for dashboard, message in [
            ('<input type="password" name="password"><script>{"sesskey":"guest"}</script>', 'did not accept'),
            ('<input name="password"><div class="g-recaptcha"></div>', 'additional sign-in step'),
        ]:
            with patch.object(web, 'request', side_effect=[Mock(text='<input name="logintoken" value="csrf">'), Mock(), Mock(text=dashboard)]), patch.object(web, 'courses') as courses:
                with self.assertRaisesRegex(MoodleError, message):
                    web.login('72442', 'private-password')
                courses.assert_not_called()
                self.assertIsNone(web.sesskey)
        web.close()
