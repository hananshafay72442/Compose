"""Feedback accepts an optional title without loosening support report validation."""
import unittest

from flask import Flask
from sqlalchemy import select

from app.extensions import db
from app.models import User
from app.support import SupportTicket, support_bp
from app.support.mail import report_email


class FeedbackTest(unittest.TestCase):
    def setUp(self):
        self.app = Flask(__name__)
        self.app.config.update(TESTING=True, SECRET_KEY='test', SQLALCHEMY_DATABASE_URI='sqlite://',
                               GMAIL_SENDER_EMAIL='sender@example.com')
        db.init_app(self.app)
        self.app.register_blueprint(support_bp)
        self.context = self.app.app_context()
        self.context.push()
        db.metadata.create_all(db.engine, tables=[User.__table__, SupportTicket.__table__])
        db.session.add(User(id=1, name='Reviewer', email='reviewer@example.com'))
        db.session.commit()
        self.client = self.app.test_client()
        with self.client.session_transaction() as session:
            session['user_id'] = 1

    def tearDown(self):
        db.session.remove()
        db.engine.dispose()
        self.context.pop()

    def post(self, **values):
        return self.client.post('/api/support', json={'kind': 'feedback', 'details': 'A useful workspace.', **values})

    def test_untitled_reviews_save_and_retry_without_duplicates(self):
        first = self.post()
        self.assertEqual(first.status_code, 201, first.json)
        self.assertEqual(first.json['title'], 'Feedback')
        retried = self.post(title='   ')
        self.assertEqual(retried.json['id'], first.json['id'])
        self.assertEqual(len(db.session.scalars(select(SupportTicket)).all()), 1)
        saved = db.session.get(SupportTicket, first.json['id'])
        self.assertEqual(saved.details, 'A useful workspace.')
        self.assertIsNotNone(saved.email_available_at)
        email = report_email(saved, 'reviewer@example.com')
        self.assertIn('Feedback', email['Subject'])
        self.assertIn('Feedback\n', email.get_content())
        self.assertIn(saved.details, email.get_content())

    def test_titles_and_reviews_are_trimmed_and_limited(self):
        result = self.post(title='  My review  ', details='  Very helpful.  ')
        self.assertEqual(result.status_code, 201, result.json)
        saved = db.session.get(SupportTicket, result.json['id'])
        self.assertEqual(saved.title, 'My review')
        self.assertEqual(saved.details, 'Very helpful.')
        self.assertEqual(self.post(title='x' * 120, details='y' * 2000).status_code, 201)
        for title in ['x' * 121, None, 123]:
            with self.subTest(title=title):
                self.assertEqual(self.post(title=title).status_code, 400)

    def test_empty_or_invalid_reviews_are_rejected(self):
        for review in ['', '  ', None, 123, 'x' * 2001]:
            with self.subTest(review=review):
                self.assertEqual(self.post(details=review).status_code, 400)
        self.assertEqual(self.client.post('/api/support', json={'kind': 'feedback'}).status_code, 400)
        self.assertEqual(len(db.session.scalars(select(SupportTicket)).all()), 0)

    def test_support_subjects_and_sign_in_remain_required(self):
        self.assertEqual(self.post(kind='problem', title='').status_code, 400)
        self.assertEqual(self.post(kind='suggestion').status_code, 400)
        self.assertEqual(self.post(kind='invalid', title='Test').status_code, 400)
        self.assertEqual(self.post(kind='problem', title='A problem').status_code, 201)
        self.assertIn('private', self.client.get('/api/support').headers['Cache-Control'])
        with self.client.session_transaction() as session:
            session.clear()
        self.assertEqual(self.post().status_code, 401)


if __name__ == '__main__':
    unittest.main()
