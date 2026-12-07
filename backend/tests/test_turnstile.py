import unittest
from types import SimpleNamespace
from unittest.mock import patch
from flask import g
from app import create_app
from app.extensions import db
from app.models import User
from app.models.email_verification import EmailVerification
from app.models.password_reset import PasswordReset


class TurnstileTest(unittest.TestCase):
    def setUp(self):
        class Config:
            TESTING = True
            SECRET_KEY = 'test-only'
            SQLALCHEMY_DATABASE_URI = 'sqlite://'
            PUBLIC_APP_URL = 'https://createcompose.com'
            TURNSTILE_ENABLED = True
            TURNSTILE_SITE_KEY = 'public-test-key'
            TURNSTILE_SECRET_KEY = 'private-test-key'
            RESEND_API_KEY = 'mail-key'
            RESEND_AUTH_FROM_EMAIL = 'accounts@createcompose.com'
            AUTH_RATE_LIMITS_ENABLED = False
        self.app = create_app(Config)
        ctx = self.app.app_context(); ctx.push(); self.addCleanup(ctx.pop)
        db.create_all(); self.addCleanup(db.drop_all)
        self.client = self.app.test_client()

    def post(self, path, fields):
        g.pop('csrf_token', None)
        csrf = self.client.get('/api/auth/csrf').json['csrf_token']
        return self.client.post('/api/auth'+path, json=fields, headers={'X-CSRFToken': csrf})

    def test_public_config_never_exposes_secret(self):
        response = self.client.get('/api/auth/turnstile')
        self.assertEqual(response.json, {'enabled': True, 'siteKey': 'public-test-key'})
        self.assertNotIn('private-test-key', response.get_data(as_text=True))
        self.assertIn('no-store', response.headers['Cache-Control'])

    def test_missing_tokens_block_password_checks_mail_queue_and_registration(self):
        with patch('app.auth.routes.authenticate_user') as auth, patch('app.auth.email_verification.send_link') as mail:
            self.assertEqual(self.post('/login', {'email':'member@example.com','password':'long-test-password'}).status_code,400)
            self.assertEqual(self.post('/registration/verification', {'email':'member@example.com'}).status_code,400)
            self.assertEqual(self.post('/password/forgot', {'email':'member@example.com'}).status_code,400)
            self.assertEqual(self.post('/registration', {'name':'Member','email':'member@example.com','password':'long-test-password',
                'confirm_password':'long-test-password','accepted_terms':True,'acknowledged_privacy':True}).status_code,400)
            auth.assert_not_called(); mail.assert_not_called()
        self.assertEqual(db.session.query(EmailVerification).count(),0)
        self.assertEqual(db.session.query(PasswordReset).count(),0)
        self.assertEqual(db.session.query(User).count(),0)

    def test_wrong_action_hostname_and_replay_rejected(self):
        for result in ({'success':True,'action':'login','hostname':'other.example'},
                       {'success':True,'action':'register','hostname':'createcompose.com'},
                       {'success':False,'error-codes':['timeout-or-duplicate']}):
            with patch('app.auth.turnstile.requests.post',return_value=SimpleNamespace(status_code=200,json=lambda:result)), patch('app.auth.routes.authenticate_user') as auth:
                response = self.post('/login', {'email':'member@example.com','password':'long-test-password','turnstile_token':'test-token'})
                self.assertEqual(response.json['code'],'turnstile_required')
                auth.assert_not_called()

    def test_valid_token_allows_email_and_uses_server_secret(self):
        result = {'success':True,'action':'verify_email','hostname':'createcompose.com'}
        with patch('app.auth.turnstile.requests.post',return_value=SimpleNamespace(status_code=200,json=lambda:result)) as verify, patch('app.auth.email_verification.send_link',return_value=True) as mail:
            response = self.post('/registration/verification', {'email':'member@example.com','turnstile_token':'test-token'})
            self.assertEqual(response.status_code,202,response.json)
            mail.assert_called_once()
            self.assertEqual(verify.call_args.kwargs['data'],{'secret':'private-test-key','response':'test-token'})
            self.assertFalse(verify.call_args.kwargs['allow_redirects'])

    def test_partial_configuration_and_provider_failure_fail_closed(self):
        self.app.config['TURNSTILE_SECRET_KEY']=''
        self.assertEqual(self.client.get('/api/auth/turnstile').status_code,503)
        self.assertEqual(self.post('/password/forgot', {'email':'member@example.com','turnstile_token':'test-token'}).status_code,503)
        self.app.config['TURNSTILE_SECRET_KEY']='private-test-key'
        with patch('app.auth.turnstile.requests.post',return_value=SimpleNamespace(status_code=503)):
            self.assertEqual(self.post('/password/forgot', {'email':'member@example.com','turnstile_token':'test-token'}).status_code,503)
        self.assertEqual(db.session.query(PasswordReset).count(),0)

    def test_unconfigured_environment_remains_available(self):
        self.app.config.update(TURNSTILE_ENABLED=False, TURNSTILE_SITE_KEY='', TURNSTILE_SECRET_KEY='')
        self.assertEqual(self.client.get('/api/auth/turnstile').json,{'enabled':False,'siteKey':None})
        self.assertEqual(self.post('/password/forgot', {'email':'member@example.com'}).status_code,202)
