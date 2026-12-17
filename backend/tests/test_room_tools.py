import math
import unittest
from unittest.mock import patch
from uuid import uuid4

from flask_migrate import downgrade, upgrade
from sqlalchemy import text

import test_messaging as fixtures
from app.extensions import db, socketio


# Reuse the existing authenticated room fixture without inheriting its tests.
class RoomToolsTest(unittest.TestCase):
    tearDown = fixtures.MessagingTest.tearDown
    sign_in = fixtures.MessagingTest.sign_in
    headers = fixtures.MessagingTest.headers
    write = fixtures.MessagingTest.write
    settings = fixtures.MessagingTest.settings

    def setUp(self):
        fixtures.MessagingTest.setUp(self)
        self.video = self.base + '/video'

    def share(self, root=None, **extra):
        return self.write((root or self.video) + '/recordings/resolve', {
            'external_id': 'dQw4w9WgXcQ', 'source_url': 'https://youtu.be/dQw4w9WgXcQ',
            'version': 1, **extra})

    def socket(self):
        return socketio.test_client(self.app, flask_test_client=self.client,
                                    auth={'csrfToken': self.headers()['X-CSRFToken']})

    def test_presets_and_admin_settings(self):
        self.assertFalse(self.client.get(self.base + '/workspace').json['room']['settings']['whiteboardEnabled'])
        project = self.write('/api/room', {'roomName': 'Project', 'preset': 'project'}).json
        self.assertTrue(self.client.get('/api/room/' + project['token'] + '/workspace').json['room']['settings']['whiteboardEnabled'])
        for data in ({'whiteboardMode': 'unknown'}, {'videoSharingMode': []}, {'whiteboardEnabled': 1}):
            self.assertEqual(self.settings(**data).status_code, 400)
        self.sign_in(2)
        self.assertEqual(self.settings(whiteboardEnabled=True).status_code, 403)

    def test_video_share_permission_and_room_isolation(self):
        recording = self.share().json['recording']
        self.sign_in(2)
        self.assertEqual(self.share().status_code, 403)
        self.assertEqual(self.client.get(self.video + '/recordings').json['recordings'][0]['id'], recording['id'])
        self.sign_in(3)
        self.assertEqual(self.client.get(self.video + '/recordings').status_code, 404)
        second = self.write('/api/room', {'roomName': 'Other'}).json['token']
        other = '/api/room/' + second + '/video'
        other_recording = self.share(other).json['recording']
        self.assertNotEqual(recording['id'], other_recording['id'])
        self.assertEqual(self.client.get(other + f"/recordings/{recording['id']}/notes").status_code, 404)
        self.write(other + f"/recordings/{other_recording['id']}/notes", {'content': 'Private to other room', 'time': 12})
        self.sign_in(1)
        self.assertEqual(self.client.get(self.video + '/notes').json['notes'], [])
        self.assertEqual(self.client.get(self.video + f"/notes?recording_id={other_recording['id']}").json['notes'], [])
        self.assertEqual(self.settings(videoSharingMode='all').status_code, 200)
        self.sign_in(2)
        self.assertEqual(self.share(version=2).status_code, 201)
        self.sign_in(1)
        self.settings(videoSharingMode='disabled')
        self.assertEqual(self.share().status_code, 403)

    def test_delete_video_requires_admin_and_only_removes_the_chosen_version(self):
        from app.models.video_workbench import Note, Task

        self.settings(videoSharingMode='all')
        other = self.share(version=2).json['recording']['id']
        self.sign_in(2)
        recording = self.share().json['recording']['id']
        path = self.video + f'/recordings/{recording}'
        note = self.write(path + '/notes', {'content': 'Review', 'time': 4}).json['note']
        root = self.video + f"/notes/{note['id']}"
        self.write(root + '/replies', {'content': 'Reply'})
        self.write(root + '/task', {'title': 'Check'})
        self.assertEqual(self.write(path, {'admin': True}, 'DELETE').status_code, 403)
        self.assertEqual(self.client.get(path).status_code, 200)
        self.sign_in(3)
        self.assertEqual(self.write(path, method='DELETE').status_code, 404)
        another_room = self.write('/api/room', {'roomName': 'Other'}).json['token']
        foreign = f'/api/room/{another_room}/video/recordings/{recording}'
        self.assertEqual(self.write(foreign, method='DELETE').status_code, 404)
        self.sign_in(4)
        self.assertEqual(self.client.delete(path).status_code, 400)
        self.assertEqual(self.write(path, method='DELETE').status_code, 200)
        self.assertEqual(self.client.get(path).status_code, 404)
        self.assertEqual(Note.query.count(), 0)
        self.assertEqual(Task.query.count(), 0)
        self.assertEqual(self.client.get(self.video + f'/recordings/{other}').status_code, 200)
        self.sign_in(1)
        room = db.session.get(fixtures.Room, self.room_id)
        room.archived_at = fixtures.utc_now()
        db.session.commit()
        self.assertEqual(self.write(self.video + f'/recordings/{other}', method='DELETE').status_code, 403)

    def test_group_video_share_resolves_live_workbench_version_and_checks_permissions(self):
        recording = self.share(version=3, title='Green’s theorem').json['recording']['id']
        source = {'kind': 'video', 'id': recording}
        def post(path):
            return self.write(path + '/share', {'clientId': str(uuid4()), 'source': source})

        other = self.write('/api/room', {'roomName': 'Another room'}).json['token']
        workspace = self.client.get(f'/api/room/{other}/workspace').json
        self.assertEqual(post(f"/api/rooms/{workspace['room']['id']}/groups/{workspace['groups'][0]['id']}/messages").status_code, 404)
        group = self.write(self.base + '/groups', {'name': 'Class'}).json['id']
        messages = f'/api/rooms/{self.room_id}/groups/{group}/messages'
        self.sign_in(2)
        self.assertEqual(post(messages).status_code, 403)
        self.sign_in(1)
        self.settings(videoSharingMode='all', messagingMode='admins')
        self.sign_in(2)
        self.assertEqual(post(messages).status_code, 403)
        self.sign_in(1)
        self.settings(messagingMode='all')
        self.sign_in(2)
        result = post(messages)
        self.assertEqual(result.status_code, 201, result.json)
        self.assertEqual(result.json['source'], {**source, 'version': 3, 'title': 'Green’s theorem',
            'url': f'/dashboard/rooms/{self.token}?view=videos&recording={recording}'})
        self.sign_in(1)
        self.assertEqual(self.write(self.video + f'/recordings/{recording}', method='DELETE').status_code, 200)
        self.assertIsNone(self.client.get(messages).json['messages'][0]['source'])
        self.assertEqual(post(messages).status_code, 404)

    def test_timestamped_notes_replies_tasks_and_identity(self):
        recording = self.share().json['recording']['id']
        self.sign_in(2)
        result = self.write(self.video + f'/recordings/{recording}/notes', {
            'content': 'Check this @Owner', 'time': 540, 'author': 'Forged', 'author_id': 1, 'kind': 'question'})
        self.assertEqual(result.status_code, 201, result.json)
        note = result.json['note']
        self.assertEqual((note['author'], note['author_id'], note['time']), ('Member', 2, 540))
        self.assertEqual(note['mentions'], ['Owner'])
        root = self.video + f"/notes/{note['id']}"
        self.assertEqual(self.write(root + '/replies', {'content': 'A reply'}).status_code, 201)
        self.assertEqual(self.write(root + '/link-document', {'document_label': 'Design'}).status_code, 200)
        task = self.write(root + '/task', {'title': 'Fix this', 'due_date': '2026-12-01'}).json['task']
        self.assertEqual(self.write(self.video + f"/tasks/{task['id']}", {'status': 'completed'}, 'PATCH').status_code, 200)
        self.assertEqual(self.write(root + '/resolve', {'resolved': True, 'resolved_by': 'Forged'}).json['note']['resolved_by'], 'Member')
        self.sign_in(4)
        rows = self.client.get(self.video + f'/recordings/{recording}/notes').json['notes']
        self.assertEqual(rows[0]['time'], 540)
        self.assertEqual(len(rows[0]['replies']), 1)
        self.assertEqual(rows[0]['tasks'][0]['status'], 'completed')
        self.sign_in(1)
        self.settings(messagingMode='disabled')
        self.sign_in(2)
        self.assertEqual(self.write(root + '/replies', {'content': 'No access'}).status_code, 403)
        self.assertEqual(self.client.get(self.video + f'/recordings/{recording}/notes').status_code, 200)

    def test_equation_sources_survive_note_reply_and_edit(self):
        recording = self.share().json['recording']['id']
        path = self.video + f'/recordings/{recording}/notes'
        body = r'Rate ⁅a/2⁆ and ⁅\matrix(a&b @Member&d)⁆'
        note = self.write(path, {'content': body, 'time': 30}).json['note']
        self.assertEqual(note['content'], body)
        self.assertNotIn('Member', note['mentions'])
        root = self.video + f"/notes/{note['id']}"
        tex = r'Answer \(\frac{a}{\sqrt{2}}\)'
        self.assertEqual(self.write(root + '/replies', {'content': tex}).status_code, 201)
        self.assertEqual(self.write(root, {'content': body + ' @Member'}, 'PATCH').status_code, 200)
        self.sign_in(2)
        row = self.client.get(path).json['notes'][0]
        self.assertEqual(row['content'], body + ' @Member')
        self.assertEqual(row['mentions'], ['Member'])
        self.assertEqual(row['replies'][0]['content'], tex)
        self.assertEqual(self.write(root, {'content': 'other'}, 'PATCH').status_code, 403)

    def test_video_validation_csrf_and_version_separation(self):
        self.assertEqual(self.client.post(self.video + '/recordings/resolve', json={}).status_code, 400)
        for data in ({'source_url': 'https://evil.example/watch?v=dQw4w9WgXcQ'}, {'version': 1.2}, {'external_id': 'wrong'}, {'version': 2**40}):
            self.assertEqual(self.share(**data).status_code, 400, data)
        one = self.share().json['recording']['id']
        two = self.share(version=2).json['recording']['id']
        self.assertNotEqual(one, two)
        self.write(self.video + f'/recordings/{one}/notes', {'content': 'Version one', 'time': 10})
        self.assertEqual(self.client.get(self.video + f'/recordings/{two}/notes').json['notes'], [])

    def test_video_thumbnail_proxies_only_room_recordings(self):
        from app.video_workbench.api.recordings import _fetch_thumbnail

        _fetch_thumbnail.cache_clear()
        self.addCleanup(_fetch_thumbnail.cache_clear)
        recording = self.share().json['recording']['id']
        path = self.video + f'/recordings/{recording}/thumbnail'
        image = b'\xff\xd8\xff\xe0fixture'
        with patch('app.video_workbench.api.recordings.monotonic', return_value=300), \
                patch('app.video_workbench.api.recordings.requests.get') as fetch:
            upstream = fetch.return_value.__enter__.return_value
            upstream.status_code = 200
            upstream.headers = {'Content-Type': 'image/jpeg'}
            upstream.iter_content.return_value = [image]
            self.sign_in(2)
            response = self.client.get(path)
            self.assertEqual((response.status_code, response.mimetype, response.data), (200, 'image/jpeg', image))
            self.assertIn('no-store', response.headers['Cache-Control'])
            self.assertEqual(self.client.head(path).status_code, 200)
            self.sign_in(3)
            self.assertEqual(self.client.get(path).status_code, 404)
            second = self.write('/api/room', {'roomName': 'Other'}).json['token']
            other_path = f'/api/room/{second}/video/recordings/{recording}/thumbnail'
            self.assertEqual(self.client.get(other_path).status_code, 404)
            fetch.assert_called_once_with('https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
                                          timeout=(2, 3), allow_redirects=False, stream=True)

            _fetch_thumbnail.cache_clear()
            upstream.status_code = 302
            self.sign_in(1)
            self.assertEqual(self.client.get(path).status_code, 404)

    def test_whiteboard_live_persistence_retry_and_history(self):
        self.settings(whiteboardEnabled=True)
        first = self.socket()
        self.assertTrue(first.emit('board:join', self.token, callback=True)['ok'])
        self.sign_in(2)
        second = self.socket()
        self.assertTrue(second.emit('board:join', self.token, callback=True)['ok'])
        action = {'key': str(uuid4()), 'element': {'tool': 'pen', 'color': '#6452eb', 'strokeWidth': 4, 'points': [{'x': 20, 'y': 30}, {'x': 90, 'y': 100}]}}
        saved = first.emit('board:commit', action, callback=True)
        self.assertTrue(saved['ok'], saved)
        self.assertEqual(first.emit('board:commit', action, callback=True)['element']['id'], saved['element']['id'])
        self.assertTrue(any(event['name'] == 'board:change' for event in second.get_received()))
        self.assertFalse(second.emit('board:history', {'key': action['key'], 'active': False}, callback=True)['ok'])
        self.assertTrue(first.emit('board:history', {'key': action['key'], 'active': False}, callback=True)['ok'])
        snapshot = second.emit('board:join', self.token, callback=True)['board']
        self.assertEqual(len(snapshot['elements']), 1)
        self.assertFalse(snapshot['elements'][0]['active'])
        self.assertTrue(first.emit('board:history', {'key': action['key'], 'active': True}, callback=True)['ok'])
        first.disconnect(); second.disconnect()
        third = self.socket()
        self.assertTrue(third.emit('board:join', self.token, callback=True)['board']['elements'][0]['active'])
        third.disconnect()

    def test_whiteboard_permissions_rechecked_and_bad_payloads(self):
        sock = self.socket()
        self.assertFalse(sock.emit('board:join', self.token, callback=True)['ok'])
        self.settings(whiteboardEnabled=True)
        self.assertTrue(sock.emit('board:join', self.token, callback=True)['ok'])
        self.sign_in(2)
        member = self.socket()
        self.assertTrue(member.emit('board:join', self.token, callback=True)['ok'])
        self.sign_in(1)
        self.settings(whiteboardMode='admins')
        action = {'key': str(uuid4()), 'element': {'tool': 'line', 'color': '#333', 'strokeWidth': 4, 'points': [{'x': 0, 'y': 0}, {'x': 1, 'y': 1}]}}
        self.assertFalse(member.emit('board:commit', action, callback=True)['ok'])
        for data in ({}, {'key': 'bad', 'element': {}}, {'key': str(uuid4()), 'element': {'tool': 'unknown'}}, {'key': str(uuid4()), 'element': {**action['element'], 'points': [{'x': math.inf, 'y': 0}]}}):
            self.assertFalse(sock.emit('board:commit', data, callback=True)['ok'])
        self.settings(whiteboardEnabled=False)
        self.assertFalse(sock.emit('board:commit', action, callback=True)['ok'])
        sock.disconnect(); member.disconnect()

    def test_existing_room_defaults_are_backfilled(self):
        downgrade(directory=self.migrations, revision='c73a9218f214')
        db.session.execute(text("UPDATE rooms SET preset = 'project' WHERE id = :id"), {'id': self.room_id})
        db.session.commit()
        upgrade(directory=self.migrations)
        db.session.expire_all()
        settings = self.client.get(self.base + '/workspace').json['room']['settings']
        self.assertTrue(settings['whiteboardEnabled'])
        self.assertEqual(settings['videoSharingMode'], 'admins')
