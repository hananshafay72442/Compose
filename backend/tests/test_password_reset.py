import unittest
from datetime import timedelta
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit
from flask import g
from app import create_app
from app.extensions import db
from app.models import User
from app.models.password_reset import PasswordReset
from app.models.messaging import utc_now
from app.auth.password_reset import dispatch_password_resets
from app.auth.services import hash_password, verify_password

OLD = 'a-long-existing-password'
NEW = 'a-different-long-password'
EMAIL = 'member@example.com'
FORGOT = '/api/auth/password/forgot'
RESET = '/api/auth/password/reset'

class PasswordResetTest(unittest.TestCase):
    def setUp(self):
        class Config:
            TESTING = True
            SECRET_KEY = 'test-only'
            SQLALCHEMY_DATABASE_URI = 'sqlite://'
            PUBLIC_APP_URL = 'https://compose.example.com'
            RESEND_API_KEY = 'test-resend-key'
            RESEND_AUTH_FROM_EMAIL = 'accounts@createcompose.com'
        self.app = create_app(Config)
        context = self.app.app_context(); context.push(); self.addCleanup(context.pop)
        db.create_all(); self.addCleanup(db.drop_all)
        self.user = User(name='Member', email=EMAIL, password_hash=hash_password(OLD))
        db.session.add(self.user); db.session.commit()
        self.uid = self.user.id
        self.client = self.app.test_client()

    def post(self, path, body, client=None):
        client = client or self.client
        g.pop('csrf_token', None)
        csrf = client.get('/api/auth/csrf').json['csrf_token']
        return client.post(path, json=body, headers={'X-CSRFToken': csrf})

    def deliver(self):
        with patch('app.auth.password_reset.send_link', return_value=True) as send:
            dispatch_password_resets()
            self.assertEqual(send.call_args.kwargs['purpose'], 'reset')
            link = urlsplit(send.call_args.args[1])
            self.assertEqual(link.scheme + '://' + link.netloc, 'https://compose.example.com')
            self.assertEqual(link.path, '/reset-password'); self.assertEqual(link.query, '')
            return parse_qs(link.fragment)['token'][0]

    def reset(self, token, **fields):
        return self.post(RESET, {'token': token, 'password': NEW, 'confirm_password': NEW, **fields})

    def test_generic_response_queue_and_single_use_session_revocation(self):
        known = self.post(FORGOT, {'email': 'Member@example.com'})
        unknown = self.post(FORGOT, {'email': 'unknown@example.com'})
        self.assertEqual(known.status_code, 202); self.assertEqual(known.json, unknown.json)
        row = db.session.get(PasswordReset, EMAIL)
        self.assertTrue(row.queued); self.assertIsNone(row.token_hash)
        second = self.app.test_client()
        self.assertEqual(self.post('/api/auth/login', {'email': EMAIL, 'password': OLD}, second).status_code, 200)
        token = self.deliver()
        row = db.session.get(PasswordReset, EMAIL)
        self.assertNotEqual(row.token_hash, token); self.assertEqual(len(row.token_hash), 64)
        result = self.reset(token); self.assertEqual(result.status_code, 200, result.json)
        self.assertEqual(self.reset(token).status_code, 400)
        self.assertEqual(second.get('/api/auth/me').status_code, 401)
        self.assertEqual(self.post('/api/auth/login', {'email': EMAIL, 'password': OLD}).status_code, 401)
        self.assertEqual(self.post('/api/auth/login', {'email': EMAIL, 'password': NEW}).status_code, 200)

    def test_expired_replaced_and_password_change_invalidates_tokens(self):
        self.post(FORGOT, {'email': EMAIL}); old = self.deliver()
        row = db.session.get(PasswordReset, EMAIL); row.requested_at = utc_now() - timedelta(minutes=2); db.session.commit()
        self.post(FORGOT, {'email': EMAIL}); new = self.deliver()
        self.assertEqual(self.reset(old).status_code, 400)
        row = db.session.get(PasswordReset, EMAIL); row.expires_at = utc_now() - timedelta(seconds=1); db.session.commit()
        self.assertEqual(self.reset(new).status_code, 400)
        row.expires_at = utc_now() + timedelta(minutes=10); self.user.session_version += 1; db.session.commit()
        self.assertEqual(self.reset(new).status_code, 400)
        self.assertTrue(verify_password(self.user.password_hash, OLD))

    def test_validation_csrf_social_only_and_failed_delivery(self):
        self.assertEqual(self.client.post(FORGOT, json={'email': EMAIL}).status_code, 400)
        self.assertEqual(self.post(FORGOT, {'email': []}).status_code, 400)
        self.post(FORGOT, {'email': EMAIL}); token = self.deliver()
        self.assertEqual(self.reset(token, password='short', confirm_password='short').status_code, 400)
        self.assertEqual(self.reset(token, confirm_password='different').status_code, 400)
        self.assertEqual(self.reset('wrong').status_code, 400)
        row = db.session.get(PasswordReset, EMAIL); row.requested_at = utc_now() - timedelta(minutes=2); db.session.commit()
        self.post(FORGOT, {'email': EMAIL})
        with patch('app.auth.password_reset.send_link', return_value=False): dispatch_password_resets()
        self.assertIsNone(db.session.get(PasswordReset, EMAIL).token_hash)
        social = User(name='Google member', email='social@example.com', google_sub='google-id'); db.session.add(social); db.session.commit()
        self.post(FORGOT, {'email': social.email})
        with patch('app.auth.password_reset.send_link') as send:
            dispatch_password_resets(); send.assert_not_called()

    def test_cooldown_retains_link_and_does_not_send_in_request(self):
        with patch('app.auth.password_reset.send_link') as send:
            self.post(FORGOT, {'email': EMAIL}); send.assert_not_called()
        token = self.deliver()
        self.assertEqual(self.post(FORGOT, {'email': EMAIL}).status_code, 202)
        self.assertEqual(self.reset(token).status_code, 200)

    def test_reset_email_uses_recovery_content_and_never_verification_copy(self):
        from types import SimpleNamespace
        from app.auth.email_verification import send_link
        response = SimpleNamespace(status_code=200, json=lambda: {'id': '12345678-1234-1234-1234-123456789abc'})
        with patch('app.auth.mail.requests.post', return_value=response) as send:
            self.assertTrue(send_link(EMAIL, 'https://compose.example.com/reset-password#token=example', purpose='reset'))
            send.assert_called_once()
            message = send.call_args.kwargs['json']
            self.assertEqual(message['subject'], 'Reset your Compose password')
            self.assertEqual(message['from'], 'Compose Accounts <accounts@createcompose.com>')
            self.assertEqual(message['to'], [EMAIL])
            self.assertEqual(message['tags'], [{'name': 'purpose', 'value': 'reset'}])
            self.assertIn('/reset-password#token=example', message['text'])
            html = message['html']
            self.assertIn('Reset password', html)
            self.assertIn('30 minutes', html)
            self.assertNotIn('Verify email address', html)

    def test_https_recovery_requires_and_accepts_same_origin_referrer(self):
        # Match Flask-WTF's production HTTPS checks, not just HTTP fixture requests.
        origin = 'https://compose.example.com'
        g.pop('csrf_token', None)
        token = self.client.get('/api/auth/csrf', base_url=origin).json['csrf_token']
        headers = {'X-CSRFToken': token}
        denied = self.client.post(FORGOT, json={'email': 'no-account@example.com'}, headers=headers, base_url=origin)
        self.assertEqual(denied.status_code, 400)
        headers['Referer'] = origin + '/forgot-password'
        accepted = self.client.post(FORGOT, json={'email': 'no-account@example.com'}, headers=headers, base_url=origin)
        self.assertEqual(accepted.status_code, 202, accepted.json)
        headers['Referer'] = 'https://other.example/forgot-password'
        denied = self.client.post(FORGOT, json={'email': 'no-account@example.com'}, headers=headers, base_url=origin)
        self.assertEqual(denied.status_code, 400)
