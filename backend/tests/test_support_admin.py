import unittest
from types import SimpleNamespace
from unittest.mock import patch
from uuid import uuid4

from flask import g

from app import create_app
from app.auth.services import hash_password
from app.extensions import db
from app.models import User
from app.models.messaging import utc_now
from app.support.mail import dispatch_support_replies


class SupportAdminTest(unittest.TestCase):
    def setUp(self):
        class Config:
            TESTING = True
            SECRET_KEY = 'admin-test'
            SQLALCHEMY_DATABASE_URI = 'sqlite://'
            SUPPORT_ADMIN_EMAILS = 'trilogicode@gmail.com'
            RESEND_API_KEY = 'test-only'

        self.app = create_app(Config)
        context = self.app.app_context()
        context.push()
        self.addCleanup(context.pop)
        db.create_all()
        self.addCleanup(db.drop_all)
        db.session.add_all([
            User(name='Member', email='member@example.com', email_verified_at=utc_now()),
            User(name='TriLogi', email='trilogicode@gmail.com', email_verified_at=utc_now()),
            User(name='TriLogi', email='outsider@example.com', email_verified_at=utc_now()),
        ])
        db.session.commit()
        self.client = self.app.test_client()
        self.sign_in(1)
        result = self.write('/api/support', {'kind':'feedback', 'title':'Test', 'details':'Help please'})
        self.assertEqual(result.status_code, 201)
        self.id = result.json['id']
        self.admin_path = '/api/support/admin/' + str(self.id)
        self.user_path = '/api/support/' + str(self.id)

    def sign_in(self, user_id):
        db.session.expire_all()
        with self.client.session_transaction() as session:
            session.clear()
            if user_id:
                session['user_id'] = user_id

    def write(self, path, body, method='POST'):
        g.pop('csrf_token', None)
        token = self.client.get('/api/auth/csrf').json['csrf_token']
        return self.client.open(path, method=method, json=body, headers={'X-CSRFToken':token})

    def test_admin_access_requires_verified_allowlisted_email(self):
        self.assertEqual(self.client.get('/api/support/admin').status_code, 403)
        self.assertEqual(self.client.get(self.admin_path).status_code, 403)
        self.assertEqual(self.write(self.admin_path, {'status':'closed'}, 'PATCH').status_code, 403)
        self.assertEqual(self.write(self.admin_path+'/reply', {'body':'no','clientId':str(uuid4())}).status_code, 403)
        self.sign_in(3)
        self.assertEqual(self.client.get('/api/support/admin').status_code, 403)
        self.assertEqual(self.client.get(self.user_path).status_code, 404)
        self.assertEqual(self.write(self.user_path+'/reply', {'body':'no','clientId':str(uuid4())}).status_code, 404)
        self.assertEqual(self.write(self.user_path+'/reopen', {}).status_code, 404)
        self.sign_in(None)
        self.assertEqual(self.client.get('/api/support/admin').status_code, 401)
        self.sign_in(2)
        self.assertEqual(self.client.get('/api/support/admin').status_code, 200)
        admin = db.session.get(User, 2)
        admin.email_verified_at = None
        db.session.commit()
        self.assertEqual(self.client.get('/api/support/admin').status_code, 403)

    def test_auth_response_uses_same_verified_role_as_admin_endpoints(self):
        self.sign_in(1)
        self.assertFalse(self.client.get('/api/auth/me').json['user']['isSupportAdmin'])
        self.sign_in(3)
        self.assertFalse(self.client.get('/api/auth/me').json['user']['isSupportAdmin'])
        admin = db.session.get(User, 2)
        admin.password_hash = hash_password('test-password-long-enough')
        db.session.commit()
        self.sign_in(None)
        response = self.write('/api/auth/login', {'email':admin.email, 'password':'test-password-long-enough'})
        self.assertEqual(response.status_code, 200, response.json)
        self.assertTrue(response.json['user']['isSupportAdmin'])
        self.assertTrue(self.client.get('/api/auth/me').json['user']['isSupportAdmin'])
        self.assertEqual(self.client.get('/api/support/admin').status_code, 200)
        self.app.config['SUPPORT_ADMIN_EMAILS'] = ''
        self.assertFalse(self.client.get('/api/auth/me').json['user']['isSupportAdmin'])
        self.assertEqual(self.client.get('/api/support/admin').status_code, 403)
        self.assertEqual(self.write('/api/auth/logout', {}).status_code, 200)
        self.assertEqual(self.client.get('/api/auth/me').status_code, 401)

    def test_reply_delivery_status_history_and_user_reopen(self):
        self.sign_in(2)
        result = self.client.get('/api/support/admin').json
        self.assertEqual(result['counts']['pending'], 1)
        self.assertEqual(result['tickets'][0]['id'], self.id)
        self.assertEqual(result['tickets'][0]['preview'], 'Help please')
        self.assertNotIn('reporter', result['tickets'][0])
        self.assertEqual(self.client.get(self.admin_path).json['reporter']['email'], 'member@example.com')
        body = {'body':'We investigated.', 'clientId':str(uuid4())}
        response = self.write(self.admin_path+'/reply', body)
        self.assertEqual(response.status_code, 200, response.json)
        self.assertEqual(response.json['status'], 'resolved')
        self.assertEqual(response.json['activity'][0]['emailStatus'], 'queued')
        # A reply records both the message and its automatic status transition.
        # Retrying must retain exactly those events, without duplicating either.
        original = response.json['activity']
        self.assertEqual([row['kind'] for row in original], ['admin_reply', 'status'])
        repeated = self.write(self.admin_path+'/reply', body).json['activity']
        self.assertEqual([row['id'] for row in repeated], [row['id'] for row in original])
        self.assertEqual(self.write(self.admin_path+'/reply', {**body,'body':'changed'}).status_code, 409)
        with patch('app.support.mail.requests.post', return_value=SimpleNamespace(status_code=200)) as resend:
            dispatch_support_replies()
            dispatch_support_replies()
            resend.assert_called_once()
            self.assertEqual(resend.call_args.kwargs['json']['to'], ['member@example.com'])
            self.assertEqual(resend.call_args.kwargs['json']['reply_to'], 'trilogicode@gmail.com')
            self.assertTrue(resend.call_args.kwargs['headers']['Idempotency-Key'].startswith('compose-support-reply/'))
        self.assertEqual(self.client.get(self.admin_path).json['activity'][0]['emailStatus'], 'sent')
        self.assertEqual(self.write(self.admin_path, {'status':'closed'}, 'PATCH').json['status'], 'closed')
        self.sign_in(1)
        result = self.client.get(self.user_path).json
        self.assertEqual(result['status'], 'closed')
        self.assertEqual(result['activity'][0]['body'], 'We investigated.')
        self.assertNotIn('actorId', result['activity'][0])
        self.assertNotIn('reporter', result)
        self.assertEqual(self.write(self.user_path+'/reply', {'body':'Still broken','clientId':str(uuid4())}).status_code,409)
        self.assertEqual(self.write(self.user_path+'/reopen', {}).json['status'], 'pending')
        self.assertEqual(self.write(self.user_path+'/reply', {'body':'Still broken','clientId':str(uuid4())}).status_code, 200)
        self.sign_in(2)
        self.assertEqual(self.client.get(self.admin_path).json['activity'][-1]['body'], 'Still broken')
