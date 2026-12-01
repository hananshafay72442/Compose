import unittest
from flask import g
from app import create_app
from app.extensions import db
from app.models import User
from sqlalchemy import select

class LoadTestAuthTest(unittest.TestCase):
    def setUp(self):
        class Config:
            TESTING=True
            SECRET_KEY='test-only-secret'
            SQLALCHEMY_DATABASE_URI='sqlite://'
            LOAD_TEST_AUTH=True
            GMAIL_CLIENT_ID='configured'
            GMAIL_CLIENT_SECRET='configured'
            GMAIL_REFRESH_TOKEN='configured'
            GMAIL_SENDER_EMAIL='compose@example.com'
            PUBLIC_APP_URL='https://compose.example.com'
            GOOGLE_CLIENT_ID='configured'
            GOOGLE_CLIENT_SECRET='configured'
            GOOGLE_REDIRECT_URI='https://compose.example.com/api/auth/google/callback'
        self.app=create_app(Config)
        ctx=self.app.app_context()
        ctx.push()
        self.addCleanup(ctx.pop)
        db.create_all()
        self.addCleanup(db.drop_all)
        self.client=self.app.test_client()

    def post(self,path,body):
        g.pop('csrf_token',None)
        token=self.client.get('/api/auth/csrf').json['csrf_token']
        return self.client.post('/api/auth/'+path,json=body,headers={'X-CSRFToken':token})

    def signup(self,email,**extra):
        return self.post('registration',{'name':'Load Test','email':email,'password':'load-test-password-1234','confirm_password':'load-test-password-1234','accepted_terms':True,'acknowledged_privacy':True,**extra})

    def test_synthetic_signup_and_password_login_only(self):
        self.assertEqual(self.client.get('/api/auth/registration/verification').json['required'],False)
        self.assertEqual(self.client.get('/api/auth/google/status').json['enabled'],False)
        self.assertEqual(self.post('registration/verification',{'email':'loadtest-1@example.com'}).status_code,503)
        self.assertEqual(self.signup('real-user@gmail.com').status_code,400)
        self.assertEqual(self.signup('loadtest-1@example.com').status_code,201)
        self.assertEqual(self.signup('loadtest-1@example.com').status_code,409)
        row=db.session.scalar(select(User).where(User.email=='loadtest-1@example.com'))
        self.assertIsNone(row.email_verified_at)
        self.assertEqual(self.post('login',{'email':'loadtest-1@example.com','password':'wrong'}).status_code,401)
        self.assertEqual(self.post('login',{'email':'loadtest-1@example.com','password':'load-test-password-1234'}).status_code,200)
        self.assertEqual(self.client.get('/api/auth/me').status_code,200)

    def test_switch_off_restores_provider_requirements(self):
        self.app.config['LOAD_TEST_AUTH']=False
        self.assertTrue(self.client.get('/api/auth/registration/verification').json['required'])
        self.assertTrue(self.client.get('/api/auth/google/status').json['enabled'])
        self.assertEqual(self.signup('loadtest-2@example.com').status_code,400)
