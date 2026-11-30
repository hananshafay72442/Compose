import unittest
from concurrent.futures import ThreadPoolExecutor
from threading import BoundedSemaphore, Event
from unittest.mock import patch
from flask import g
from app import create_app
from app.extensions import db
from app.models import User
from app.auth.services import InvalidCredentialsError,hash_password,verify_password
from app.auth_limits import login_password_slot, password_slot, PasswordWorkBusy

class AuthLimitsTest(unittest.TestCase):
    def setUp(self):
        class Config:
            TESTING=True
            SECRET_KEY='test-only-key'
            SQLALCHEMY_DATABASE_URI='sqlite://'
        self.app=create_app(Config)
        ctx=self.app.app_context()
        ctx.push()
        self.addCleanup(ctx.pop)
        db.create_all()
        self.addCleanup(db.drop_all)
        self.client=self.app.test_client()

    def post(self,path,data,client=None):
        client=client or self.client
        g.pop('csrf_token',None)
        token=client.get('/api/auth/csrf').json['csrf_token']
        return client.post('/api/auth/'+path,json=data,headers={'X-CSRFToken':token})

    @patch('app.auth.routes.authenticate_user',side_effect=InvalidCredentialsError('Invalid email or password.'))
    def test_account_budget_cannot_be_reset_by_cookie_or_case(self,auth):
        for i in range(5):
            self.assertEqual(self.post('login',{'email':'member@example.com','password':'incorrect'}).status_code,401)
        other=self.app.test_client()
        result=self.post('login',{'email':' MEMBER@EXAMPLE.COM ','password':'incorrect'},other)
        self.assertEqual(result.status_code,429)
        self.assertEqual(result.headers['Retry-After'],'60')
        self.assertEqual(auth.call_count,5)
        self.assertEqual(self.post('login',{'email':'other@example.com','password':'incorrect'},other).status_code,401)

    @patch('app.auth.routes.authenticate_user',side_effect=InvalidCredentialsError('Invalid email or password.'))
    def test_global_budget(self,auth):
        for i in range(24):
            self.assertEqual(self.post('login',{'email':f'account-{i}@example.com','password':'incorrect'}).status_code,401)
        self.assertEqual(self.post('login',{'email':'another@example.com','password':'incorrect'}).status_code,429)
        self.assertEqual(auth.call_count,24)

    def test_three_wrong_passwords_start_account_cooldown(self):
        correct = 'a-long-valid-password'
        db.session.add_all([
            User(name='Member', email='member@example.com', password_hash=hash_password(correct)),
            User(name='Other', email='other@example.com', password_hash=hash_password(correct)),
        ])
        db.session.commit()
        wrong = {'email': 'member@example.com', 'password': 'wrong-password'}
        with patch('app.auth_limits.monotonic', return_value=100) as clock:
            with patch('app.performance_limits.monotonic', new=clock):
                self.assertEqual(self.post('login', wrong).status_code, 401)
                self.assertEqual(self.post('login', wrong).status_code, 401)
                third = self.post('login', wrong)
                self.assertEqual(third.status_code, 429)
                self.assertEqual(third.headers['Retry-After'], '30')

                clock.return_value = 110
                other_client = self.app.test_client()
                member = {'email': ' MEMBER@EXAMPLE.COM ', 'password': correct}
                for _ in range(25):
                    blocked = self.post('login', member, other_client)
                    self.assertEqual(blocked.status_code, 429)
                    self.assertEqual(blocked.headers['Retry-After'], '20')
                other = {'email': 'other@example.com', 'password': correct}
                self.assertEqual(self.post('login', other, other_client).status_code, 200)

                clock.return_value = 130
                self.assertEqual(self.post('login', member, other_client).status_code, 200)
                clock.return_value = 145
                self.assertEqual(self.post('login', wrong).status_code, 401)
                self.assertEqual(self.post('login', wrong).status_code, 401)
                fresh = self.post('login', wrong)
                self.assertEqual(fresh.status_code, 429)
                self.assertEqual(fresh.headers['Retry-After'], '30')

    def test_cooldown_escalates_and_expires_for_unknown_accounts(self):
        wrong = {'email': 'missing@example.com', 'password': 'wrong-password'}
        with patch('app.auth_limits.monotonic', return_value=100) as clock:
            with patch('app.performance_limits.monotonic', new=clock):
                for delay in (30, 60, 120, 120):
                    self.assertEqual(self.post('login', wrong).status_code, 401)
                    self.assertEqual(self.post('login', wrong).status_code, 401)
                    result = self.post('login', wrong)
                    self.assertEqual(result.status_code, 429)
                    self.assertEqual(result.headers['Retry-After'], str(delay))
                    clock.return_value += delay

                clock.return_value += 900
                self.assertEqual(self.post('login', wrong).status_code, 401)
                self.assertEqual(self.post('login', wrong).status_code, 401)
                result = self.post('login', wrong)
                self.assertEqual(result.status_code, 429)
                self.assertEqual(result.headers['Retry-After'], '30')

    def test_password_slot_preserves_hashing_and_releases(self):
        with password_slot():
            with self.assertRaises(PasswordWorkBusy):hash_password('a-long-valid-password')
            with self.assertRaises(PasswordWorkBusy):verify_password('some-hash','password')
        value=hash_password('a-long-valid-password')
        self.assertTrue(verify_password(value,'a-long-valid-password'))
        self.assertFalse(verify_password(value,'different-password'))

    def test_registration_busy_returns_retryable_error(self):
        body={'name':'Test','email':'test@example.com','password':'a-long-valid-password','confirm_password':'a-long-valid-password'}
        with password_slot():
            r=self.post('registration',body)
            self.assertEqual(r.status_code,503)
            self.assertEqual(r.headers['Retry-After'],'3')
        self.assertEqual(self.post('registration',body).status_code,201)

    def test_login_waits_for_serial_password_slot(self):
        waiting = Event()
        entered = Event()

        def login():
            waiting.set()
            with login_password_slot():
                entered.set()

        with ThreadPoolExecutor(max_workers=1) as pool:
            with password_slot():
                submitted = pool.submit(login)
                self.assertTrue(waiting.wait(1))
                self.assertFalse(entered.wait(0.05))
            submitted.result(timeout=1)
        self.assertTrue(entered.is_set())

    def test_login_timeout_releases_queue_capacity(self):
        with patch('app.auth_limits._login_requests', BoundedSemaphore(1)):
            with patch('app.auth_limits.LOGIN_WAIT_SECONDS', 0), password_slot():
                with self.assertRaises(PasswordWorkBusy):
                    with login_password_slot():
                        self.fail('Concurrent password work must stay serialized')
            with login_password_slot():
                with self.assertRaises(PasswordWorkBusy):
                    with login_password_slot():
                        self.fail('The login queue must stay bounded')

    def test_registration_identity_limit(self):
        for i in range(3):
            self.assertEqual(self.post('registration',{'email':'test@example.com'}).status_code,400)
        self.assertEqual(self.post('registration',{'email':'test@example.com'}).status_code,429)

    def test_auth_body_is_bounded(self):
        g.pop('csrf_token',None)
        token=self.client.get('/api/auth/csrf').json['csrf_token']
        r=self.client.post('/api/auth/login',json={'email':'test@example.com','password':'x'*20000},headers={'X-CSRFToken':token})
        self.assertEqual(r.status_code,413)
