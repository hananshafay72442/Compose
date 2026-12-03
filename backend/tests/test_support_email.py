import unittest
from base64 import urlsafe_b64decode
from datetime import timedelta
from email import policy
from email.parser import BytesParser
from types import SimpleNamespace
from unittest.mock import patch

from flask import g

from app import create_app
from app.extensions import db
from app.models import User
from app.models.messaging import utc_now
from app.support import SupportTicket
from app.support.mail import dispatch_support_email


class SupportEmailTest(unittest.TestCase):
    def setUp(self):
        class Config:
            TESTING = True
            SECRET_KEY = 'test-support'
            SQLALCHEMY_DATABASE_URI = 'sqlite://'
            GMAIL_CLIENT_ID = GMAIL_CLIENT_SECRET = GMAIL_REFRESH_TOKEN = 'test'
            GMAIL_SENDER_EMAIL = 'compose@example.com'
            RESEND_API_KEY = ''

        self.app = create_app(Config)
        context = self.app.app_context()
        context.push()
        self.addCleanup(context.pop)
        db.create_all()
        self.addCleanup(db.drop_all)
        user = User(name='Member', email='member@example.com', email_verified_at=utc_now())
        db.session.add(user)
        db.session.commit()
        self.user_id = user.id
        self.client = self.app.test_client()
        with self.client.session_transaction() as session:
            session['user_id'] = user.id

    def submit(self, **fields):
        g.pop('csrf_token', None)
        token = self.client.get('/api/auth/csrf').json['csrf_token']
        return self.client.post('/api/support', json={
            'kind': 'suggestion', 'title': 'Room settings', 'details': 'Please add a shorter label.', **fields,
        }, headers={'X-CSRFToken': token})

    def test_ticket_is_saved_and_mailed_once_to_the_team_with_the_session_email(self):
        responses = [
            SimpleNamespace(status_code=200, json=lambda: {'access_token': 'test-token'}),
            SimpleNamespace(status_code=200),
        ]
        fields = {'email': 'other@example.com', 'to': 'other@example.com', 'title': 'Room settings\nBcc: invalid@example.com'}
        with patch('app.gmail.requests.post', side_effect=responses) as gmail:
            opened = self.submit(**fields)
            self.assertEqual(opened.status_code, 201)
            repeated = self.submit(**fields)
            self.assertEqual(repeated.json, opened.json)
            self.assertEqual(self.client.get('/api/support').json['tickets'], [opened.json])
            gmail.assert_not_called()
            ticket = db.session.get(SupportTicket, opened.json['id'])
            dispatch_support_email()
            dispatch_support_email()
            self.assertEqual(gmail.call_count, 2)
            message = BytesParser(policy=policy.default).parsebytes(urlsafe_b64decode(gmail.call_args.kwargs['json']['raw']))
        self.assertEqual(message['To'], 'trilogicode@gmail.com')
        self.assertEqual(message['From'], 'Compose <compose@example.com>')
        self.assertEqual(message['Reply-To'], 'member@example.com')
        self.assertIsNone(message['Bcc'])
        self.assertIn(f'Compose feedback #{ticket.id}', message['Subject'])
        self.assertIn('Please add a shorter label.', message.get_content())
        self.assertIsNotNone(ticket.email_sent_at)
        self.assertIsNone(ticket.email_available_at)

    def test_resend_sends_branded_feedback_with_authenticated_reply_address(self):
        self.app.config.update(RESEND_API_KEY='test-resend',
                               RESEND_FROM_EMAIL='support@createcompose.com')
        opened = self.submit(email='other@example.com', to='other@example.com')
        self.assertEqual(opened.status_code, 201)
        ticket_id = opened.json['id']
        with patch('app.support.mail.requests.post', return_value=SimpleNamespace(status_code=200)) as resend, \
                patch('app.support.mail.send_gmail_message') as gmail:
            dispatch_support_email()
            dispatch_support_email()
            gmail.assert_not_called()
            resend.assert_called_once()
            self.assertEqual(resend.call_args.args[0], 'https://api.resend.com/emails')
            args = resend.call_args.kwargs
            self.assertEqual(args['headers']['Authorization'], 'Bearer test-resend')
            self.assertEqual(args['headers']['Idempotency-Key'], f'compose-support/{ticket_id}')
            self.assertFalse(args['allow_redirects'])
            message = args['json']
            self.assertEqual(message['from'], 'Compose Support <support@createcompose.com>')
            self.assertEqual(message['to'], ['trilogicode@gmail.com'])
            self.assertEqual(message['reply_to'], 'member@example.com')
            self.assertIn('Submitted by: Member', message['text'])
            self.assertIn('Email: member@example.com', message['text'])
            self.assertIn('Please add a shorter label.', message['text'])
        self.assertIsNotNone(db.session.get(SupportTicket, ticket_id).email_sent_at)

    def test_resend_failure_keeps_ticket_queued_without_gmail_fallback(self):
        self.app.config.update(RESEND_API_KEY='test-resend')
        ticket_id = self.submit().json['id']
        now = utc_now() + timedelta(seconds=1)
        with patch('app.support.mail.utc_now', return_value=now), \
                patch('app.support.mail.requests.post', return_value=SimpleNamespace(status_code=403)) as resend, \
                patch('app.support.mail.send_gmail_message') as gmail:
            dispatch_support_email()
            resend.assert_called_once()
            gmail.assert_not_called()
        ticket = db.session.get(SupportTicket, ticket_id)
        self.assertIsNone(ticket.email_sent_at)
        self.assertEqual(ticket.email_attempts, 1)
        self.assertEqual(ticket.email_available_at, now + timedelta(minutes=5))

    def test_failed_delivery_retries_without_emailing_preexisting_reports(self):
        old = SupportTicket(user_id=self.user_id, kind='problem', title='Old report', details='Already saved')
        db.session.add(old)
        db.session.commit()
        ticket = db.session.get(SupportTicket, self.submit().json['id'])
        now = utc_now() + timedelta(seconds=1)
        with patch('app.support.mail.utc_now', return_value=now), \
                patch('app.support.mail.send_gmail_message', return_value=False) as send:
            dispatch_support_email()
            dispatch_support_email()
            send.assert_called_once()
        self.assertEqual(ticket.email_available_at, now + timedelta(minutes=5))
        self.assertEqual(ticket.email_attempts, 1)
        self.assertIsNone(ticket.email_sent_at)
        self.assertIsNone(old.email_available_at)
        self.assertEqual(old.email_attempts, 0)

        retry = ticket.email_available_at + timedelta(seconds=1)
        with patch('app.support.mail.utc_now', return_value=retry), \
                patch('app.support.mail.send_gmail_message', return_value=True) as send:
            dispatch_support_email()
            send.assert_called_once()
        self.assertEqual(ticket.email_attempts, 2)
        self.assertEqual(ticket.email_sent_at, retry)
        self.assertIsNone(ticket.email_available_at)
