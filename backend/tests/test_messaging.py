import io
import tempfile
import unittest
from datetime import timedelta
from pathlib import Path
from uuid import uuid4

from flask import g
from flask_migrate import upgrade, downgrade
from sqlalchemy import select, text

from app import create_app
from app.extensions import db, socketio
from app.models.messaging import RoomMessage, utc_now
from app.models import Room, RoomGroup, RoomMember, User


class MessagingTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        class Config:
            TESTING = True
            SECRET_KEY = 'messaging-test'
            SQLALCHEMY_DATABASE_URI = 'sqlite:///' + str(Path(self.temp.name) / 'chat.db')
            SQLALCHEMY_TRACK_MODIFICATIONS = False
            MESSAGING_UPLOAD_DIR = str(Path(self.temp.name) / 'uploads')
        self.app = create_app(Config)
        self.context = self.app.app_context()
        self.context.push()
        self.migrations = str(Path(__file__).resolve().parents[1] / 'migrations')
        upgrade(directory=self.migrations)
        db.session.add_all([User(name=name, email=name.lower() + '@example.com', password_hash='unused')
                            for name in ('Owner', 'Member', 'Outsider', 'Admin')])
        db.session.commit()
        self.client = self.app.test_client()
        self.sign_in(1)
        self.token = self.write('/api/room', {'roomName': 'Team'}).json['token']
        self.base = '/api/room/' + self.token
        data = self.client.get(self.base + '/workspace').json
        self.room_id, self.group_id = data['room']['id'], data['groups'][0]['id']
        self.root = f'/api/rooms/{self.room_id}/groups/{self.group_id}/messages'
        for user in (2, 4):
            self.sign_in(user)
            self.write('/api/room/join', {'token': self.token})
        self.sign_in(1)
        self.write(self.base + '/members/4', {'role': 'admin'}, 'PATCH')

    def tearDown(self):
        db.session.remove()
        db.engine.dispose()
        self.context.pop()
        self.temp.cleanup()

    def sign_in(self, user_id):
        db.session.expire_all()
        with self.client.session_transaction() as session:
            session.clear()
            if user_id:
                session['user_id'] = user_id

    def headers(self):
        g.pop('csrf_token', None)
        return {'X-CSRFToken': self.client.get('/api/auth/csrf').json['csrf_token']}

    def write(self, path, body=None, method='POST'):
        return self.client.open(path, method=method, json=body, headers=self.headers())

    def send(self, body='Hello', client_id=None, root=None):
        return self.write(root or self.root, {'body': body, 'clientId': client_id or str(uuid4())})

    def settings(self, **data):
        return self.write(self.base + '/settings', data, 'PATCH')

    def upload(self, name='notes.txt', content=b'Hello', root=None):
        return self.client.post((root or self.root) + '/upload', data={'file': (io.BytesIO(content), name)},
                                headers=self.headers(), content_type='multipart/form-data')

    def test_profile_avatar_persists_and_is_shared_with_members_and_messages(self):
        self.assertIsNone(self.client.get('/api/account').json['user']['avatar'])
        result = self.write('/api/account/profile', {'avatar': 'portrait-5'}, 'PATCH')
        self.assertEqual(result.status_code, 200, result.json)
        db.session.remove()
        self.assertEqual(self.client.get('/api/account').json['user']['avatar'], 'portrait-5')
        self.assertEqual(self.client.get('/api/auth/me').json['user']['avatar'], 'portrait-5')
        self.write('/api/account/profile', {'bio': 'Still me'}, 'PATCH')
        self.assertEqual(self.send().json['senderAvatar'], 'portrait-5')
        for invalid in ['portrait-0', 'portrait-10', '', {}, True, 'https://example.com/avatar']:
            response = self.write('/api/account/profile', {'avatar': invalid}, 'PATCH')
            self.assertEqual(response.status_code, 400, response.json)
        self.sign_in(2)
        owner = next(member for member in self.client.get(self.base + '/workspace').json['members'] if member['id'] == 1)
        self.assertEqual(owner['avatar'], 'portrait-5')
        self.assertEqual(self.client.get(self.root).json['messages'][0]['senderAvatar'], 'portrait-5')
        self.assertIsNone(self.client.get('/api/account').json['user']['avatar'])
        self.sign_in(1)
        self.assertIsNone(self.write('/api/account/profile', {'avatar': None}, 'PATCH').json['user']['avatar'])

    def test_edit_window_author_and_group_search(self):
        message = self.send('Draft wording').json
        path = f'{self.root}/{message["id"]}'
        self.sign_in(2)
        self.assertEqual(self.write(path, {'body': 'Not mine'}, 'PATCH').status_code, 403)
        self.sign_in(1)
        edit = self.write(path, {'body': 'Final wording'}, 'PATCH')
        self.assertEqual(edit.status_code, 200, edit.json)
        self.assertIsNotNone(edit.json['editedAt'])
        self.assertEqual(self.client.get(self.root + '/search?q=FINAL').json['messages'][0]['body'], 'Final wording')
        self.assertEqual(self.client.get(self.root + '/search?q=Draft').json['messages'], [])
        row = db.session.get(RoomMessage, message['id'])
        row.created_at = utc_now() - timedelta(minutes=15)
        db.session.commit()
        self.assertEqual(self.write(path, {'body': 'Too late'}, 'PATCH').status_code, 409)

    def test_reaction_details_are_private_and_only_include_published_group_messages(self):
        message = self.send().json
        path = f'{self.root}/{message["id"]}'
        details = path + '/reactions'
        self.assertEqual(self.client.get(details).json, {'reactions': []})
        other = self.write(self.base + '/groups', {'name': 'Other'}).json['id']
        self.write(path + '/reaction', {'emoji': '👍'}, 'PUT')
        self.sign_in(2)
        self.write('/api/account/profile', {'avatar': 'portrait-5'}, 'PATCH')
        self.write(path + '/reaction', {'emoji': '😮'}, 'PUT')
        self.write(path + '/reaction', {'emoji': '❤️'}, 'PUT')
        response = self.client.get(details)
        self.assertEqual(response.json['reactions'], [
            {'userId': 2, 'name': 'Member', 'avatar': 'portrait-5', 'emoji': '❤️'},
            {'userId': 1, 'name': 'Owner', 'avatar': None, 'emoji': '👍'},
        ])
        self.assertIn('no-store', response.headers['Cache-Control'])
        self.write(path + '/reaction', {'emoji': None}, 'PUT')
        self.assertEqual(len(self.client.get(details).json['reactions']), 1)
        self.sign_in(3)
        self.assertIn(self.client.get(details).status_code, (403, 404))
        self.sign_in(1)
        self.assertEqual(self.client.get(details.replace(f'/groups/{self.group_id}/', f'/groups/{other}/')).status_code, 404)
        row = db.session.get(RoomMessage, message['id'])
        row.review_status = 'pending'
        db.session.commit()
        self.assertEqual(self.client.get(details).status_code, 404)
        row.review_status = 'published'
        row.deleted_at = utc_now()
        db.session.commit()
        self.assertEqual(self.client.get(details).status_code, 404)

    def test_reactions_and_forward_are_group_scoped(self):
        message = self.send('Please review').json
        path = f'{self.root}/{message["id"]}'
        second = self.write(self.base + '/groups', {'name': 'Updates'}).json['id']
        self.sign_in(2)
        self.assertEqual(self.write(path + '/reaction', {'emoji': '👍'}, 'PUT').json['reactions'],
                         [{'emoji': '👍', 'count': 1, 'mine': True}])
        self.sign_in(1)
        self.assertFalse(self.client.get(path).json['reactions'][0]['mine'])
        self.assertEqual(self.write(path + '/reaction', {'emoji': '👍'}, 'PUT').json['reactions'][0]['count'], 2)
        self.assertEqual(self.write(path + '/reaction', {'emoji': None}, 'PUT').json['reactions'][0]['count'], 1)
        forward = self.write(path + '/forward', {'groupId': second, 'clientId': str(uuid4())})
        self.assertEqual(forward.status_code, 201, forward.json)
        self.assertTrue(forward.json['forwarded'])
        self.assertEqual(forward.json['body'], message['body'])
        self.assertIsNone(forward.json['replyTo'])
        self.assertEqual(self.write(path + '/forward', {'groupId': 9999, 'clientId': str(uuid4())}).status_code, 404)

    def test_scheduled_send_is_private_cancellable_and_rechecks_permissions(self):
        from app.messaging.scheduled import dispatch_scheduled
        group = self.write(self.base + '/groups', {'name': 'Meeting'}).json
        group_path = f"/api/rooms/{self.room_id}/groups/{group['id']}"
        original = self.send('Meeting notes', root=group_path + '/messages').json
        queue = group_path + '/scheduled-messages'
        send_at = utc_now() + timedelta(hours=2)
        data = {'body': 'Check the notes', 'sendAt': send_at.isoformat() + 'Z',
                'clientId': str(uuid4()), 'replyToId': original['id']}
        self.sign_in(2)
        job = self.write(queue, data)
        self.assertEqual(job.status_code, 201, job.json)
        self.assertEqual(self.write(queue, data).json['id'], job.json['id'])
        self.sign_in(1)
        self.assertEqual(self.client.get(queue).json['messages'], [])
        self.assertEqual(self.write(queue + '/' + str(job.json['id']), method='DELETE').status_code, 404)
        self.sign_in(None)
        self.assertEqual(dispatch_scheduled(send_at - timedelta(seconds=1)), 0)
        self.assertEqual(dispatch_scheduled(send_at), 1)
        self.assertEqual(dispatch_scheduled(send_at), 0)
        self.sign_in(2)
        messages = self.client.get(group_path + '/messages').json['messages']
        self.assertEqual((messages[-1]['senderId'], messages[-1]['replyTo']['id']), (2, original['id']))
        data['clientId'] = str(uuid4())
        cancel = self.write(queue, data).json['id']
        self.assertEqual(self.write(queue + '/' + str(cancel), method='DELETE').status_code, 200)
        data['clientId'] = str(uuid4())
        self.assertEqual(self.write(queue, data).status_code, 201)
        self.sign_in(1)
        self.assertEqual(self.settings(messagingMode='admins').status_code, 200)
        self.assertEqual(dispatch_scheduled(send_at), 0)
        self.sign_in(2)
        self.assertTrue(self.client.get(queue).json['messages'][0]['failure'])

    def test_workspace_presence_is_visible_only_to_members(self):
        socket = socketio.test_client(self.app, flask_test_client=self.client, auth={'csrfToken': self.headers()['X-CSRFToken']})
        try:
            self.assertTrue(socket.is_connected())
            members = self.client.get(self.base + '/workspace').json['members']
            self.assertTrue(next(row['online'] for row in members if row['id'] == 1))
            self.assertFalse(next(row['online'] for row in members if row['id'] == 2))
            self.sign_in(3)
            self.assertEqual(self.client.get(self.base + '/workspace').status_code, 404)
        finally:
            socket.disconnect()

    def test_persistence_retry_and_sender_names(self):
        self.sign_in(2)
        identifier = str(uuid4())
        first = self.send('  Hello team  ', identifier)
        self.assertEqual(first.status_code, 201)
        self.assertEqual(first.json['senderName'], 'Member')
        self.assertEqual(first.json['body'], 'Hello team')
        self.assertEqual(self.send('Hello team', identifier).json['id'], first.json['id'])
        db.session.remove()
        self.assertEqual(len(self.client.get(self.root).json['messages']), 1)
        self.sign_in(4)
        self.assertEqual(self.client.get(self.root).json['messages'][0]['id'], first.json['id'])

    def test_workspace_conversation_previews_follow_visible_history(self):
        second_group = self.write(self.base + '/groups', {'name': 'Planning'}).json['id']
        second_root = f'/api/rooms/{self.room_id}/groups/{second_group}/messages'
        first = self.send('First\nupdate').json
        self.send('A separate conversation', root=second_root)
        newest = self.upload().json

        def previews():
            data = self.client.get(self.base + '/workspace').json
            return {group['id']: group['lastMessage'] for group in data['groups']}

        self.sign_in(2)
        self.assertEqual(previews()[self.group_id]['text'], 'notes.txt')
        self.assertEqual(previews()[second_group]['text'], 'A separate conversation')

        self.sign_in(1)
        self.assertEqual(self.settings(requireUploadApproval=True).status_code, 200)
        self.sign_in(2)
        pending = self.upload(name='pending.txt')
        self.assertEqual(pending.status_code, 202)
        self.assertEqual(previews()[self.group_id]['id'], newest['id'])
        self.sign_in(1)
        self.assertEqual(self.write(f'{self.root}/{newest["id"]}', method='DELETE').status_code, 200)
        self.assertEqual(previews()[self.group_id]['id'], first['id'])
        self.assertEqual(previews()[self.group_id]['text'], 'First update')
        self.sign_in(3)
        self.assertEqual(self.client.get(self.base + '/workspace').status_code, 404)

    def test_nonmembers_and_logged_out_users(self):
        self.sign_in(3)
        for result in (self.client.get(self.root), self.send(), self.upload(), self.client.get(self.base + '/workspace')):
            self.assertEqual(result.status_code, 404)
        for user in (None, 999):
            self.sign_in(user)
            self.assertEqual(self.send().status_code, 401)
            self.assertEqual(self.client.get(self.root).status_code, 401)

    def test_room_and_group_permissions(self):
        group = self.write(self.base + '/groups', {'name': 'Planning'}).json
        group_url = f"{self.base}/groups/{group['id']}"
        root = f"/api/rooms/{self.room_id}/groups/{group['id']}/messages"
        self.assertEqual(self.settings(messagingMode='admins').status_code, 200)
        self.sign_in(2)
        self.assertEqual(self.send(root=root).status_code, 403)
        self.assertEqual(self.upload(root=root).status_code, 403)
        self.assertEqual(self.settings(messagingMode='all').status_code, 403)
        self.sign_in(4)
        self.assertEqual(self.send(root=root).status_code, 201)
        self.sign_in(1)
        self.write(group_url, {'messagingMode': 'all'}, 'PATCH')
        self.sign_in(2)
        self.assertEqual(self.send(root=root).status_code, 403)
        self.sign_in(1)
        self.settings(messagingMode='all')
        self.write(group_url, {'messagingMode': 'admins'}, 'PATCH')
        self.sign_in(2)
        self.assertEqual(self.send(root=root).status_code, 403)
        self.sign_in(1)
        self.settings(messagingMode='disabled')
        self.assertEqual(self.send(root=root).status_code, 403)
        self.assertEqual(self.client.get(root).status_code, 200)

    def test_general_allows_room_members_to_message_even_when_other_groups_are_paused(self):
        from app.messaging.scheduled import dispatch_scheduled

        default = db.session.get(RoomGroup, self.group_id)
        default.name = 'Main chat'
        default.messaging_mode = 'disabled'
        db.session.commit()
        custom = self.write(self.base + '/groups', {'name': 'General'}).json
        custom_root = f"/api/rooms/{self.room_id}/groups/{custom['id']}/messages"
        self.assertFalse(custom['isGeneral'])
        self.settings(messagingMode='disabled', allowUploads=False)
        self.write(self.base + '/members/2', {'canMessage': False}, 'PATCH')
        self.sign_in(2)
        groups = self.client.get(self.base + '/workspace').json['groups']
        general = next(group for group in groups if group['id'] == self.group_id)
        self.assertEqual((general['name'], general['isGeneral'], general['messagingMode']),
                         ('Main chat', True, 'all'))
        posted = self.send()
        self.assertEqual(posted.status_code, 201, posted.json)
        self.assertEqual(self.send(root=custom_root).status_code, 403)
        forwarded = self.write(f"{self.root}/{posted.json['id']}/forward",
                               {'groupId': custom['id'], 'clientId': str(uuid4())})
        self.assertEqual(forwarded.status_code, 403)
        self.assertEqual(self.upload().json['error'], 'File sharing is disabled in this room.')

        send_at = utc_now() + timedelta(hours=1)
        scheduled = self.write(self.root.rsplit('/', 1)[0] + '/scheduled-messages',
                               {'body': 'Later', 'sendAt': send_at.isoformat() + 'Z', 'clientId': str(uuid4())})
        self.assertEqual(scheduled.status_code, 201, scheduled.json)
        self.assertEqual(dispatch_scheduled(send_at), 1)
        self.sign_in(1)
        changed = self.write(self.base + f'/groups/{self.group_id}', {'messagingMode': 'admins'}, 'PATCH')
        self.assertEqual(changed.json['messagingMode'], 'all')
        room = db.session.get(Room, self.room_id)
        room.archived_at = utc_now()
        db.session.commit()
        self.sign_in(2)
        self.assertEqual(self.send().status_code, 403)

    def test_member_restriction_and_owner_controls(self):
        group = self.write(self.base + '/groups', {'name': 'Planning'}).json
        root = f"/api/rooms/{self.room_id}/groups/{group['id']}/messages"
        self.write(self.base + '/members/2', {'canMessage': False}, 'PATCH')
        self.sign_in(2)
        self.assertEqual(self.send(root=root).status_code, 403)
        self.assertEqual(self.upload(root=root).status_code, 403)
        self.assertEqual(self.client.get(root).status_code, 200)
        self.sign_in(4)
        self.assertEqual(self.write(self.base + '/members/2', {'role': 'admin'}, 'PATCH').status_code, 403)
        self.sign_in(1)
        self.assertEqual(self.write(self.base + '/members/1', {'role': 'member'}, 'PATCH').status_code, 403)
        self.write(self.base + '/members/2', {'canMessage': True, 'role': 'admin'}, 'PATCH')
        self.settings(messagingMode='admins')
        self.sign_in(2)
        self.assertEqual(self.send(root=root).status_code, 201)

    def test_groups_permissions_and_cross_room_isolation(self):
        self.sign_in(2)
        self.assertEqual(self.write(self.base + '/groups', {'name': 'Design'}).status_code, 403)
        self.sign_in(1)
        self.settings(membersCanCreateGroups=True)
        self.sign_in(2)
        created = self.write(self.base + '/groups', {'name': 'Design'})
        self.assertEqual(created.status_code, 201)
        self.assertEqual(self.write(self.base + '/groups', {'name': 'Design'}).status_code, 409)
        other_group = f'/api/rooms/{self.room_id}/groups/{created.json["id"]}/messages'
        self.assertEqual(self.send(root=other_group).status_code, 201)
        self.assertEqual(self.client.get(self.root).json['messages'], [])
        self.sign_in(1)
        token = self.write('/api/room', {'roomName': 'Other'}).json['token']
        other_id = self.client.get('/api/room/' + token + '/workspace').json['room']['id']
        wrong = f'/api/rooms/{other_id}/groups/{self.group_id}/messages'
        self.assertEqual(self.client.get(wrong).status_code, 404)
        self.assertEqual(self.send(root=wrong).status_code, 404)

    def test_pause_joining_preserves_existing_members(self):
        self.settings(allowJoining=False)
        self.sign_in(3)
        self.assertEqual(self.write('/api/room/join', {'token': self.token}).status_code, 403)
        self.sign_in(2)
        self.assertEqual(self.write('/api/room/join', {'token': self.token}).status_code, 200)
        self.assertEqual(self.send().status_code, 201)

    def test_private_files_and_deletion(self):
        self.sign_in(2)
        response = self.upload('../notes.txt')
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json['attachment']['name'], 'notes.txt')
        url = self.root + '/files/' + str(response.json['attachment']['id'])
        self.sign_in(3)
        self.assertEqual(self.client.get(url).status_code, 404)
        self.sign_in(4)
        result = self.client.get(url)
        self.assertEqual(result.data, b'Hello')
        self.assertIn('attachment;', result.headers['Content-Disposition'])
        result.close()
        self.assertEqual(self.write(self.root + '/' + str(response.json['id']), method='DELETE').status_code, 200)
        self.assertEqual(self.client.get(url).status_code, 404)
        self.assertEqual(self.client.get(self.root).json['messages'], [])

    def test_file_validation_and_upload_permission(self):
        for filename, content in [('notes.exe', b'x'), ('notes.pdf', b'not pdf'), ('notes.txt', b'')]:
            self.assertEqual(self.upload(filename, content).status_code, 400)
        self.assertEqual(self.upload(content=b'x' * (10 * 1024 * 1024 + 1)).status_code, 413)
        self.assertEqual(self.upload('notes.pdf', b'%PDF-1.4 test').status_code, 201)
        self.settings(allowUploads=False)
        self.assertEqual(self.upload().status_code, 403)
        self.assertEqual(self.send().status_code, 201)

    def test_delete_authorization(self):
        self.sign_in(2)
        member_message = self.send().json
        self.sign_in(4)
        admin_message = self.send().json
        self.sign_in(2)
        self.assertEqual(self.write(self.root + '/' + str(admin_message['id']), method='DELETE').status_code, 403)
        self.assertEqual(self.write(self.root + '/' + str(member_message['id']), method='DELETE').status_code, 200)
        self.sign_in(1)
        self.assertEqual(self.write(self.root + '/' + str(admin_message['id']), method='DELETE').status_code, 200)

    def test_pins_are_shared_limited_reversible_and_live(self):
        ids = [self.send(str(i)).json['id'] for i in range(4)]
        def pin(index, value=True):
            return self.write(f'{self.root}/{ids[index]}/pin', {'pinned': value}, 'PUT')
        self.sign_in(2)
        for i in range(3):
            self.assertEqual(len(pin(i).json['pins']), i + 1)
        self.assertEqual(len(pin(0).json['pins']), 3)
        self.assertEqual(pin(3).status_code, 409)
        self.assertEqual(pin(0, 'false').status_code, 400)
        self.sign_in(1)
        self.assertEqual({p['id'] for p in self.client.get(self.root).json['pins']}, set(ids[:3]))
        self.write(f'{self.root}/{ids[1]}', {'body': 'Updated text'}, 'PATCH')
        self.assertIn('Updated text', [p['text'] for p in self.client.get(self.root).json['pins']])
        self.assertEqual(len(pin(0, False).json['pins']), 2)
        self.assertEqual(len(pin(3).json['pins']), 3)
        self.write(f'{self.root}/{ids[1]}', method='DELETE')
        self.assertEqual({p['id'] for p in pin(0).json['pins']}, {ids[0], ids[2], ids[3]})
        self.sign_in(3)
        self.assertEqual(pin(0, False).status_code, 404)

    def test_pins_require_group_write_access_and_respect_visibility(self):
        group = self.write(self.base + '/groups', {'name': 'Other'}).json
        root = f"/api/rooms/{self.room_id}/groups/{group['id']}/messages"
        message_id = self.send(root=root).json['id']
        path = f'{root}/{message_id}/pin'
        self.assertEqual(self.write(f'{self.root}/{message_id}/pin', {'pinned': True}, 'PUT').status_code, 404)
        self.assertEqual(self.write(path, {'pinned': True}, 'PUT').status_code, 200)
        self.assertEqual(self.client.get(self.root).json['pins'], [])
        self.write(self.base + '/members/2', {'canMessage': False}, 'PATCH')
        self.sign_in(2)
        self.assertEqual(self.write(path, {'pinned': False}, 'PUT').status_code, 403)
        self.assertEqual(len(self.client.get(root).json['pins']), 1)
        db.session.get(RoomMessage, message_id).review_status = 'pending'
        db.session.commit()
        self.assertEqual(self.client.get(root).json['pins'], [])

    def test_history_pagination_and_validation(self):
        for number in range(55):
            self.assertEqual(self.send(str(number)).status_code, 201)
        recent = self.client.get(self.root).json
        self.assertEqual(len(recent['messages']), 50)
        self.assertTrue(recent['hasMore'])
        older = self.client.get(self.root + '?before=' + str(recent['messages'][0]['id'])).json
        self.assertEqual(len(older['messages']), 5)
        first_id = older['messages'][0]['id']
        self.write(f'{self.root}/{first_id}/pin', {'pinned': True}, 'PUT')
        self.assertEqual(self.client.get(self.root).json['pins'][0]['id'], first_id)
        self.assertNotIn('pins', older)
        self.assertFalse(older['hasMore'])
        for before in ('no', '0', '-1', '99999999999999999999'):
            self.assertEqual(self.client.get(self.root + '?before=' + before).status_code, 400)
        for body in ('', ' ', 'x' * 2001, [], None):
            self.assertEqual(self.send(body).status_code, 400)
        self.assertEqual(self.write(self.root, {'body': 'Hi', 'clientId': 'bad'}).status_code, 400)
        self.assertEqual(self.settings(messagingMode=[]).status_code, 400)
        self.assertEqual(self.settings(allowUploads='true').status_code, 400)

    def test_csrf_and_removed_membership(self):
        self.assertEqual(self.client.post(self.root, json={'body': 'Hi'}).status_code, 400)
        self.sign_in(2)
        self.assertEqual(self.send().status_code, 201)
        db.session.delete(db.session.get(RoomMember, (self.room_id, 2)))
        db.session.commit()
        self.assertEqual(self.send().status_code, 404)
        self.assertEqual(self.client.get(self.root).status_code, 404)

    def test_socketio_auth_live_signal_and_group_isolation(self):
        token = self.headers()['X-CSRFToken']
        denied = socketio.test_client(self.app, flask_test_client=self.client, auth={'csrfToken': 'bad'})
        self.assertFalse(denied.is_connected())
        client = socketio.test_client(self.app, flask_test_client=self.client, auth={'csrfToken': token})
        self.assertTrue(client.is_connected())
        self.assertTrue(client.emit('msg:join', {'roomId': self.room_id, 'groupId': self.group_id}, callback=True)['ok'])
        self.assertFalse(client.emit('msg:join', {'roomId': self.room_id, 'groupId': 99999}, callback=True)['ok'])
        self.send('Live message')
        received = client.get_received()
        self.assertEqual(received[-1]['name'], 'msg:changed')
        self.assertEqual(received[-1]['args'][0], {'roomId': self.room_id, 'groupId': self.group_id})
        self.assertNotIn('Live message', str(received))
        client.emit('msg:leave', {'roomId': self.room_id, 'groupId': self.group_id}, callback=True)
        self.send('Not subscribed')
        self.assertEqual(client.get_received(), [])
        client.disconnect()
        self.sign_in(3)
        outsider = socketio.test_client(self.app, flask_test_client=self.client,
                                        auth={'csrfToken': self.headers()['X-CSRFToken']})
        self.assertFalse(outsider.emit('msg:join', {'roomId': self.room_id, 'groupId': self.group_id}, callback=True)['ok'])
        outsider.disconnect()

    def test_existing_rooms_migration_backfill(self):
        db.session.remove()
        downgrade(revision='b42d8910a731', directory=self.migrations)
        db.session.execute(text("INSERT INTO rooms (token, room_name, description, preset, owner_id, created_at) VALUES ('123456', 'Legacy', '', 'project', 1, CURRENT_TIMESTAMP)"))
        db.session.commit()
        upgrade(directory=self.migrations)
        legacy = db.session.scalar(select(Room).where(Room.token == '123456'))
        groups = db.session.scalars(select(RoomGroup).where(RoomGroup.room_id == legacy.id)).all()
        self.assertEqual([group.name for group in groups], ['General'])
        self.assertEqual(legacy.messaging_mode, 'all')
        self.assertEqual(len(db.session.scalars(select(User)).all()), 4)

    def test_room_types_pictures_and_legacy_defaults(self):
        for preset in ('general', 'university', 'project', 'study', 'community'):
            result = self.write('/api/room', {'roomName': preset, 'preset': preset})
            self.assertEqual(result.status_code, 201, result.json)
            self.assertEqual(result.json['preset'], preset)
            self.assertIsNone(result.json['avatar'])
            details = self.client.get('/api/room/' + result.json['token'] + '/workspace').json['room']
            self.assertEqual(details['settings']['whiteboardEnabled'], preset == 'project')
            self.assertTrue(details['settings']['allowUploads'])
            self.assertEqual(details['settings']['videoSharingMode'], 'admins')
        result = self.write('/api/room', {'roomName': 'Picture room', 'preset': 'general', 'avatar': 'room-8'})
        self.assertEqual(result.status_code, 201, result.json)
        token = result.json['token']
        self.assertEqual(result.json['avatar'], 'room-8')
        row = next(room for room in self.client.get('/api/room').json['rooms'] if room['token'] == token)
        self.assertEqual(row['avatar'], 'room-8')
        path = '/api/room/' + token + '/settings'
        self.sign_in(2)
        self.write('/api/room/join', {'token': token})
        self.assertEqual(self.write(path, {'avatar': 'room-2'}, 'PATCH').status_code, 403)
        self.sign_in(1)
        changed = self.write(path, {'avatar': 'room-4', 'preset': 'study'}, 'PATCH')
        self.assertEqual(changed.status_code, 200, changed.json)
        self.assertEqual(changed.json['preset'], 'study')
        self.assertEqual(changed.json['avatar'], 'room-4')
        reset = self.write(path, {'avatar': None}, 'PATCH')
        self.assertIsNone(reset.json['avatar'])
        for avatar in ('room-0', 'room-10', 'https://example.com/image.jpg', {}, True):
            invalid = self.write(path, {'avatar': avatar, 'preset': 'general'}, 'PATCH')
            self.assertEqual(invalid.status_code, 400, invalid.json)
        self.assertEqual(self.client.get('/api/room/' + token + '/workspace').json['room']['preset'], 'study')
        self.assertEqual(self.write('/api/room', {'roomName': 'Invalid', 'preset': 'invalid'}).status_code, 400)
        legacy = self.write('/api/room', {'roomName': 'Legacy request'})
        self.assertEqual(legacy.json['preset'], 'university')
        self.assertIsNone(legacy.json['avatar'])

    def test_initial_room_permissions_are_saved_and_validated(self):
        settings = {
            'messagingMode': 'admins', 'eventCreationMode': 'admins', 'videoSharingMode': 'disabled',
            'whiteboardEnabled': False, 'whiteboardMode': 'disabled', 'allowUploads': False,
            'membersCanCreateGroups': True, 'allowJoining': False, 'requireJoinApproval': True,
            'requireUploadApproval': True, 'uploadLimitMb': 64,
        }
        created = self.write('/api/room', {'roomName': 'Custom project', 'preset': 'project', 'settings': settings})
        self.assertEqual(created.status_code, 201, created.json)
        self.assertTrue(created.json['isOwner'])
        token = created.json['token']
        workspace = self.client.get(f'/api/room/{token}/workspace').json
        self.assertEqual(workspace['room']['settings'], settings)
        self.assertEqual([group['name'] for group in workspace['groups']], ['General'])

        self.sign_in(2)
        self.assertEqual(self.write('/api/room/join', {'token': token}).status_code, 403)
        self.sign_in(1)
        enabled = self.write('/api/room', {'roomName': 'Custom general', 'preset': 'general',
                                           'settings': {'whiteboardEnabled': True}})
        self.assertEqual(enabled.status_code, 201, enabled.json)
        room = self.client.get(f"/api/room/{enabled.json['token']}/workspace").json['room']
        self.assertTrue(room['settings']['whiteboardEnabled'])

        for invalid in (None, [], {'whiteboardEnabled': 'false'}, {'videoSharingMode': 'inherit'},
                        {'eventCreationMode': 'disabled'}, {'uploadLimitMb': True}):
            result = self.write('/api/room', {'roomName': 'Invalid settings', 'settings': invalid})
            self.assertEqual(result.status_code, 400, result.json)
        self.assertFalse(any(room['roomName'] == 'Invalid settings' for room in self.client.get('/api/room').json['rooms']))

    def test_durable_upload_survives_missing_local_directory(self):
        import shutil
        from app.models.messaging import MessageAttachmentChunk
        content = b'Persistent chat file' * 100000
        response = self.upload('persistent.txt', content)
        self.assertEqual(response.status_code, 201, response.json)
        attachment = response.json['attachment']
        self.assertGreater(len(db.session.scalars(select(MessageAttachmentChunk).where(
            MessageAttachmentChunk.attachment_id == attachment['id'])).all()), 1)
        shutil.rmtree(self.app.config['MESSAGING_UPLOAD_DIR'], ignore_errors=True)
        download = self.client.get(self.root + '/files/' + str(attachment['id']))
        self.assertEqual(download.status_code, 200)
        self.assertEqual(download.data, content)
        self.assertIn('attachment', download.headers['Content-Disposition'])
        download.close()
        self.assertEqual(self.write(self.root + '/' + str(response.json['id']), method='DELETE').status_code, 200)
        self.assertEqual(list(db.session.scalars(select(MessageAttachmentChunk))), [])

    def test_file_contents_must_match_extensions(self):
        import zipfile
        self.app.config['PERFORMANCE_LIMITS_ENABLED'] = False
        for extension in ('png', 'jpg', 'doc', 'ppt', 'xls', 'docx', 'xlsx', 'pptx'):
            self.assertEqual(self.upload('fake.' + extension, b'plain text').status_code, 400)
        self.assertEqual(self.upload('binary.txt', b'abc\x00def').status_code, 400)
        data = io.BytesIO()
        with zipfile.ZipFile(data, 'w') as archive:
            archive.writestr('[Content_Types].xml', '<Types/>')
            archive.writestr('word/document.xml', '<document/>')
        self.assertEqual(self.upload('valid.docx', data.getvalue()).status_code, 201)
        self.assertEqual(self.upload('wrong.xlsx', data.getvalue()).status_code, 400)


if __name__ == '__main__':
    unittest.main()
