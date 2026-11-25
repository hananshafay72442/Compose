import unittest
import test_messaging as fixtures
from app.extensions import db


class SupportTest(unittest.TestCase):
    setUp = fixtures.MessagingTest.setUp
    tearDown = fixtures.MessagingTest.tearDown
    sign_in = fixtures.MessagingTest.sign_in
    headers = fixtures.MessagingTest.headers
    write = fixtures.MessagingTest.write
    settings = fixtures.MessagingTest.settings

    def test_report_private_validation_retry_and_status(self):
        body = {'kind': 'problem', 'title': 'Cannot attach a file', 'details': 'Upload fails after choosing a PDF.'}
        first = self.write('/api/support', body)
        self.assertEqual(first.status_code, 201, first.json)
        self.assertEqual(self.write('/api/support', body).json['id'], first.json['id'])
        self.assertEqual(len(self.client.get('/api/support').json['tickets']), 1)
        self.sign_in(2)
        self.assertEqual(self.client.get('/api/support').json['tickets'], [])
        self.sign_in(1)
        for invalid in [{**body, 'kind': 'bad'}, {**body, 'title': ' '}, {**body, 'details': 'x'*2001}]:
            self.assertEqual(self.write('/api/support', invalid).status_code, 400)
        result = self.app.test_cli_runner().invoke(args=['support-tickets', '--ticket', str(first.json['id']), '--status', 'resolved'])
        self.assertEqual(result.exit_code, 0, result.output)
        self.assertEqual(self.client.get('/api/support').json['tickets'][0]['status'], 'resolved')
        self.sign_in(None)
        self.assertEqual(self.client.get('/api/support').status_code, 401)
