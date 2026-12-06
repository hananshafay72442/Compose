import unittest
from app.auth.services import register_user
from app.models import UserSettings
from app.extensions import db
import test_messaging as fixtures


class ProductTourTest(unittest.TestCase):
    setUp = fixtures.MessagingTest.setUp
    tearDown = fixtures.MessagingTest.tearDown
    sign_in = fixtures.MessagingTest.sign_in
    headers = fixtures.MessagingTest.headers
    write = fixtures.MessagingTest.write

    def test_existing_users_are_not_interrupted(self):
        settings = self.client.get('/api/account').json['settings']
        self.assertTrue(settings['workspaceTourSeen'])
        self.assertTrue(settings['roomTourSeen'])

    def test_new_signup_and_account_scoped_dismissal(self):
        user = register_user('New member', 'new-tour@example.com', None,
                             google_subject='product-tour-test', accepted_policies=True)
        user_id = user.id
        row = db.session.get(UserSettings, user_id)
        self.assertFalse(row.workspace_tour_seen)
        self.assertFalse(row.room_tour_seen)
        self.sign_in(user_id)
        result = self.write('/api/account/settings',
                            {'workspaceTourSeen': True, 'roomTourSeen': True}, 'PATCH')
        self.assertEqual(result.status_code, 200, result.json)
        self.sign_in(1)
        self.assertTrue(self.client.get('/api/account').json['settings']['roomTourSeen'])
        self.sign_in(user_id)
        self.assertTrue(self.client.get('/api/account').json['settings']['workspaceTourSeen'])
        self.assertTrue(self.client.get('/api/account').json['settings']['roomTourSeen'])
        response = self.write('/api/account/settings', {'roomTourSeen': False}, 'PATCH')
        self.assertEqual(response.status_code, 200, response.json)
        self.sign_in(1)
        self.assertTrue(self.client.get('/api/account').json['settings']['roomTourSeen'])
        self.sign_in(user_id)
        self.assertFalse(self.client.get('/api/account').json['settings']['roomTourSeen'])
        self.assertEqual(self.write('/api/account/settings', {'roomTourSeen': 'false'}, 'PATCH').status_code, 400)
