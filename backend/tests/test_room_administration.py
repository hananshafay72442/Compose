from pathlib import Path
from unittest import TestCase
from uuid import uuid4

from flask_migrate import downgrade, upgrade
from sqlalchemy import inspect

from app.extensions import db, socketio
import test_messaging as fixtures


class RoomAdministrationTest(TestCase):
    sign_in = fixtures.MessagingTest.sign_in
    headers = fixtures.MessagingTest.headers
    write = fixtures.MessagingTest.write
    settings = fixtures.MessagingTest.settings
    send = fixtures.MessagingTest.send
    upload = fixtures.MessagingTest.upload

    def setUp(self):
        fixtures.MessagingTest.setUp(self)
        self.admin = self.base + '/administration'
        self.socket = None

    def tearDown(self):
        try:
            if self.socket and self.socket.is_connected():
                self.socket.disconnect()
        finally:
            fixtures.MessagingTest.tearDown(self)

    def queue(self, key):
        response = self.client.get(self.admin)
        self.assertEqual(response.status_code, 200, response.json)
        return response.json[key]

    def review(self, queue, item_id, decision, reason='Test review'):
        return self.write(f'{self.admin}/{queue}/{item_id}', dict(decision=decision, reason=reason), 'PATCH')

    def test_join_approval_removal_and_reapplication(self):
        self.assertEqual(self.settings(requireJoinApproval=True).status_code, 200)
        self.sign_in(3)
        for _ in range(2):
            self.assertEqual(self.write('/api/room/join', {'token': self.token}).status_code, 202)
        self.assertEqual(self.client.get(self.base + '/workspace').status_code, 404)
        self.sign_in(2)
        self.assertEqual(self.client.get(self.admin).status_code, 403)
        self.assertEqual(self.client.get(self.admin + '/audit').status_code, 403)
        self.sign_in(4)
        request, = self.queue('requests')
        self.assertEqual(self.review('requests', request['id'], 'reject', 'Invitation expired.').status_code, 200)
        self.sign_in(3)
        self.assertEqual(self.write('/api/room/join', {'token': self.token}).json['error'], 'Invitation expired.')
        self.sign_in(4)
        self.assertEqual(self.review('requests', request['id'], 'allow').status_code, 200)
        self.sign_in(3)
        self.assertEqual(self.write('/api/room/join', {'token': self.token}).status_code, 202)
        self.sign_in(4)
        request, = self.queue('requests')
        self.assertEqual(self.review('requests', request['id'], 'approve').status_code, 200)
        self.sign_in(3)
        self.assertEqual(self.client.get(self.base + '/workspace').status_code, 200)
        self.socket = socketio.test_client(self.app, flask_test_client=self.client,
                                           auth={'csrfToken': self.headers()['X-CSRFToken']})
        self.assertTrue(self.socket.emit('room:join', {'token': self.token}, callback=True)['ok'])
        self.socket.get_received()
        self.sign_in(4)
        self.assertEqual(self.write(self.base + '/members/1', {'reason': 'Invalid target'}, 'DELETE').status_code, 403)
        self.assertEqual(self.write(self.base + '/members/3', {'reason': 'Project access ended'}, 'DELETE').status_code, 200)
        self.socket.get_received()
        self.settings(allowUploads=False)
        self.assertFalse(self.socket.get_received())
        self.sign_in(3)
        self.assertEqual(self.client.get(self.root).status_code, 404)
        self.assertEqual(self.write('/api/room/join', {'token': self.token}).status_code, 403)

    def test_upload_review_is_private_and_storage_is_enforced(self):
        self.assertEqual(self.settings(uploadLimitMb=1, requireUploadApproval=True).status_code, 200)
        self.sign_in(2)
        response = self.upload(content=b'x' * 1048576)
        self.assertEqual(response.status_code, 202, response.json)
        message_id = response.json['id']
        self.assertEqual(self.upload().status_code, 413)
        self.assertEqual(self.client.get(self.root).json['messages'], [])
        self.assertEqual(self.client.get(self.base + '/submissions').json['submissions'][0]['status'], 'pending')
        self.sign_in(4)
        row, = self.queue('submissions')
        self.assertEqual(self.queue('usedBytes'), 1048576)
        normal_file = f"{self.root}/files/{row['file']['id']}"
        review_file = f'{self.admin}/submissions/{message_id}/file'
        self.assertEqual(self.client.get(normal_file).status_code, 404)
        self.assertEqual(self.client.get(f'/api/rooms/{self.room_id}/visual-board/sources/file').json['sources'], [])
        with self.client.get(review_file) as response:
            self.assertEqual(len(response.data), 1048576)
        self.sign_in(2)
        self.assertEqual(self.client.get(review_file).status_code, 403)
        self.assertEqual(self.review('submissions', message_id, 'approve').status_code, 403)
        self.sign_in(4)
        self.assertEqual(self.review('submissions', message_id, 'reject', 'Upload the final draft.').status_code, 200)
        self.assertEqual(self.queue('usedBytes'), 0)
        self.assertEqual(list(Path(self.app.config['MESSAGING_UPLOAD_DIR']).iterdir()), [])
        self.sign_in(2)
        rejected, = self.client.get(self.base + '/submissions').json['submissions']
        self.assertEqual((rejected['status'], rejected['reason']), ('rejected', 'Upload the final draft.'))
        second = self.upload().json['id']
        self.sign_in(4)
        self.assertEqual(self.review('submissions', second, 'approve').status_code, 200)
        self.assertEqual(self.review('submissions', second, 'approve').status_code, 409)
        self.sign_in(2)
        row, = self.client.get(self.root).json['messages']
        self.assertEqual(row['id'], second)
        with self.client.get(f"{self.root}/files/{row['attachment']['id']}") as response:
            self.assertEqual(response.data, b'Hello')

    def test_reports_are_private_and_moderation_is_audited(self):
        message = self.send('Reportable').json
        report_path = f"{self.root}/{message['id']}/reports"
        self.sign_in(3)
        self.assertEqual(self.write(report_path, dict(reason='Outsider')).status_code, 404)
        self.sign_in(2)
        for _ in range(2):
            self.assertEqual(self.write(report_path, dict(reason='Inappropriate message')).status_code, 201)
        self.sign_in(4)
        report, = self.queue('reports')
        self.assertEqual(report['body'], 'Reportable')
        self.assertEqual(self.review('reports', report['id'], 'remove', 'Removed after review').status_code, 200)
        self.assertEqual(self.queue('reports'), [])
        self.assertEqual(self.client.get(self.root).json['messages'], [])
        row = self.client.get(self.admin + '/audit').json['entries'][0]
        self.assertEqual((row['actor'], row['action'], row['targetId'], row['reason']),
                         ('Admin', 'report.remove', message['id'], 'Removed after review'))
        self.sign_in(3)
        other = self.write('/api/room', {'roomName': 'Other room'}).json
        self.assertEqual(self.write(f"/api/room/{other['token']}/administration/reports/{report['id']}",
                                    {'decision': 'remove', 'reason': 'Cross-room'}, 'PATCH').status_code, 404)

    def test_owner_transfer_archive_and_live_permissions(self):
        self.assertEqual(self.settings(whiteboardEnabled=True).status_code, 200)
        socket = self.socket = socketio.test_client(self.app, flask_test_client=self.client,
                                                    auth={'csrfToken': self.headers()['X-CSRFToken']})
        self.assertTrue(socket.emit('board:join', self.token, callback=True)['ok'])
        self.assertEqual(self.write(self.admin + '/owner', {'userId': 4, 'reason': 'New lead'}, 'PUT').status_code, 200)
        self.assertEqual(self.write(self.admin + '/archive', {'archived': True, 'reason': 'Past project'}, 'PUT').status_code, 403)
        self.sign_in(4)
        self.assertEqual(self.write(self.admin + '/archive', {'archived': True, 'reason': 'Past project'}, 'PUT').status_code, 200)
        self.assertEqual(self.send().status_code, 403)
        self.assertEqual(self.settings(allowJoining=True).status_code, 403)
        draw = {'key': str(uuid4()), 'element': {'tool': 'pen', 'color': '#413', 'strokeWidth': 3,
                                                'points': [{'x': 1, 'y': 1}]}}
        self.assertFalse(socket.emit('board:commit', draw, callback=True)['ok'])
        self.assertTrue(self.client.get(self.base + '/workspace').json['room']['archived'])
        self.assertEqual(self.client.get(self.root).status_code, 200)
        self.sign_in(3)
        self.assertEqual(self.write('/api/room/join', {'token': self.token}).status_code, 403)
        self.sign_in(4)
        self.assertEqual(self.write(self.admin + '/archive', {'archived': False, 'reason': 'Project resumed'}, 'PUT').status_code, 200)
        self.assertTrue(socket.emit('board:commit', draw, callback=True)['ok'])
        self.assertEqual(self.send().status_code, 201)

    def test_downgrade_keeps_unreviewed_files_private(self):
        self.assertEqual(self.send('Existing message').status_code, 201)
        self.assertEqual(self.settings(requireUploadApproval=True).status_code, 200)
        self.assertEqual(self.upload().status_code, 202)
        downgrade(directory=self.migrations, revision='93e024c5b7af')
        self.assertNotIn('room_audit', inspect(db.engine).get_table_names())
        upgrade(directory=self.migrations)
        rows = self.client.get(self.root).json['messages']
        self.assertEqual([row['body'] for row in rows], ['Existing message'])
