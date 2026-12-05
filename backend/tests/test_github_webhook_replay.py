import hashlib
import hmac
import json
import unittest
from unittest.mock import patch
from app.extensions import db
from app.models import User, Contribution
from sqlalchemy import select
import test_messaging as fixtures


class GithubWebhookReplayTest(unittest.TestCase):
    setUp = fixtures.MessagingTest.setUp
    tearDown = fixtures.MessagingTest.tearDown
    sign_in = fixtures.MessagingTest.sign_in
    headers = fixtures.MessagingTest.headers
    write = fixtures.MessagingTest.write

    def test_verified_commit_is_counted_once_and_outsider_is_not_credited(self):
        db.session.get(User, 2).github_id = 4321
        db.session.get(User, 3).github_id = 9876
        db.session.commit()
        settings = self.write(self.base + '/pulse/settings', {'repository': 'owner/project'}, 'PUT')
        self.assertEqual(settings.status_code, 200, settings.json)
        secret = settings.json['secret']
        endpoint = '/api/github-hooks/' + self.token
        sha, outsider_sha = 'a' * 40, 'b' * 40

        def deliver(commit, signature=True):
            body = json.dumps({'repository': {'full_name': 'owner/project'}, 'ref': 'refs/heads/main',
                               'size': 1, 'commits': [{'id': commit}]}).encode()
            digest = hmac.new(secret.encode(), body, hashlib.sha256).hexdigest() if signature else '0' * 64
            return self.client.post(endpoint, data=body, content_type='application/json',
                                    headers={'X-Hub-Signature-256': 'sha256=' + digest, 'X-GitHub-Event': 'push'})

        with patch('app.github_hooks.requests.get') as get:
            self.assertEqual(deliver(sha, False).status_code, 403)
            get.assert_not_called()
            get.return_value.status_code = 200
            get.return_value.json.return_value = {'sha': sha, 'author': {'id': 4321, 'type': 'User', 'login': 'member'},
                'commit': {'author': {'date': '2026-01-01T00:00:00Z'}, 'message': 'Verified contribution'}}
            first = deliver(sha)
            self.assertEqual(first.status_code, 200, first.json)
            self.assertEqual(first.json['credited'], 1)
            self.assertEqual(deliver(sha).json['credited'], 0)
            self.assertEqual(get.call_count, 1)
            get.return_value.json.return_value = {'sha': outsider_sha, 'author': {'id': 9876, 'type': 'User', 'login': 'outsider'},
                'commit': {'author': {'date': '2026-01-01T00:00:00Z'}, 'message': 'Not a member'}}
            self.assertEqual(deliver(outsider_sha).json['credited'], 0)
        rows = db.session.scalars(select(Contribution).where(Contribution.room_id == self.room_id, Contribution.kind == 'commit')).all()
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0].user_id, 2)
        self.assertTrue(rows[0].external_url.endswith(sha))

    def test_rotated_webhook_secret_cannot_credit_inflight_delivery(self):
        from app.models import PulseSettings
        db.session.get(User, 2).github_id = 4321
        db.session.commit()
        settings = self.write(self.base + '/pulse/settings', {'repository': 'owner/project'}, 'PUT')
        secret = settings.json['secret']
        sha = 'c' * 40
        body = json.dumps({'repository': {'full_name': 'owner/project'}, 'ref': 'refs/heads/main',
                           'size': 1, 'commits': [{'id': sha}, {'id': sha}]}).encode()
        digest = hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
        def verify(*args, **kwargs):
            row = db.session.get(PulseSettings, self.room_id)
            row.webhook_secret = 'f' * 64
            db.session.commit()
            from unittest.mock import Mock
            response = Mock(status_code=200)
            response.json.return_value = {'sha': sha, 'author': {'id': 4321, 'type': 'User', 'login': 'member'},
                'commit': {'author': {'date': '2026-01-01T00:00:00Z'}, 'message': 'Old delivery'}}
            return response
        with patch('app.github_hooks.requests.get', side_effect=verify) as get:
            response = self.client.post('/api/github-hooks/' + self.token, data=body, content_type='application/json',
                                        headers={'X-Hub-Signature-256': 'sha256=' + digest, 'X-GitHub-Event': 'push'})
            self.assertEqual(response.status_code, 409, response.json)
            self.assertEqual(get.call_count, 1)
        self.assertEqual(db.session.scalars(select(Contribution).where(Contribution.room_id == self.room_id,
                                                        Contribution.kind == 'commit')).all(), [])
