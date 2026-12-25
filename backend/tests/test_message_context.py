import io
import json
import unittest
from pathlib import Path
from uuid import uuid4

from flask_migrate import downgrade, upgrade
from sqlalchemy import inspect, text
import test_messaging as fixtures
from app.extensions import db
from app.models import User, RoomMember


class MessageContextTest(unittest.TestCase):
    tearDown = fixtures.MessagingTest.tearDown
    sign_in = fixtures.MessagingTest.sign_in
    headers = fixtures.MessagingTest.headers
    write = fixtures.MessagingTest.write
    settings = fixtures.MessagingTest.settings

    def setUp(self):
        fixtures.MessagingTest.setUp(self)
        for user_id, name in [(1, 'Mohid Ahmed'), (2, 'Hanan Shafay'), (3, 'Outside Person'), (4, 'Room Admin')]:
            db.session.get(User, user_id).name = name
        db.session.commit()
        self.original = self.message('Original message').json

    def message(self, body='Reply text', root=None, **extra):
        return self.write(root or self.root, {'body': body, 'clientId': str(uuid4()), **extra})

    def test_replies_and_mentions_persist_with_room_history(self):
        self.sign_in(2)
        response = self.message('😀 @Mohid Ahmed, please review.', replyToId=self.original['id'], mentionIds=[1])
        self.assertEqual(response.status_code, 201, response.json)
        row = response.json
        self.assertEqual(row['replyTo']['body'], 'Original message')
        self.assertEqual(row['replyTo']['senderName'], 'Mohid Ahmed')
        self.assertEqual(row['mentions'], [{'userId': 1, 'name': 'Mohid Ahmed'}])
        db.session.remove()
        saved = self.client.get(self.root).json['messages'][-1]
        self.assertEqual(saved['id'], row['id'])
        self.assertEqual(saved['replyTo'], row['replyTo'])
        self.assertEqual(saved['mentions'], row['mentions'])

    def test_shared_reply_title_respects_current_source_visibility(self):
        share = self.write(self.root + '/share', {
            'clientId': str(uuid4()), 'create': {'kind': 'announcement', 'title': 'Writing notes',
                                                 'announcement': 'Read before class.'}
        }).json
        reply = self.message('Thanks!', replyToId=share['id']).json
        history = self.client.get(self.root).json['messages']
        self.assertEqual(history[-1]['replyTo']['sourceTitle'], 'Writing notes')
        self.assertEqual(history[-1]['replyTo']['senderId'], 1)
        from app.models import Announcements
        db.session.delete(db.session.get(Announcements, share['source']['id']))
        db.session.commit()
        result = self.client.get(self.root + '/' + str(reply['id'])).json
        self.assertNotIn('sourceTitle', result['replyTo'])
        self.assertNotIn('Writing notes', str(result))

    def test_reply_cannot_reference_another_group_or_room(self):
        group = self.write(self.base+'/groups', {'name': 'Other'}).json
        other_root = f'/api/rooms/{self.room_id}/groups/{group["id"]}/messages'
        other = self.message('Other group secret', root=other_root).json
        response = self.message(replyToId=other['id'])
        self.assertEqual(response.status_code, 404)
        self.assertNotIn('secret', str(response.json))
        self.sign_in(3)
        room = self.write('/api/room', {'roomName':'Private'}).json
        workspace = self.client.get('/api/room/'+room['token']+'/workspace').json
        private_root = f'/api/rooms/{workspace["room"]["id"]}/groups/{workspace["groups"][0]["id"]}/messages'
        private = self.message('Private room secret', root=private_root).json
        self.sign_in(1)
        self.assertEqual(self.message(replyToId=private['id']).status_code, 404)

    def test_deleted_sources_are_masked_and_cannot_receive_new_replies(self):
        replied = self.message(replyToId=self.original['id']).json
        self.write(self.root+'/'+str(self.original['id']), method='DELETE')
        saved = next(row for row in self.client.get(self.root).json['messages'] if row['id'] == replied['id'])
        self.assertTrue(saved['replyTo']['deleted'])
        self.assertIsNone(saved['replyTo']['body'])
        self.assertIsNone(saved['replyTo']['attachmentName'])
        self.assertEqual(self.message(replyToId=self.original['id']).status_code, 404)

    def test_retry_is_idempotent_even_if_reply_source_was_deleted(self):
        client_id = str(uuid4())
        first = self.message('Persisted reply', clientId=client_id, replyToId=self.original['id']).json
        self.write(self.root+'/'+str(self.original['id']), method='DELETE')
        retry = self.message('Persisted reply', clientId=client_id, replyToId=self.original['id'])
        self.assertEqual(retry.status_code, 201)
        self.assertEqual(retry.json['id'], first['id'])
        self.assertTrue(retry.json['replyTo']['deleted'])

    def test_tags_only_accept_current_room_members_and_matching_text(self):
        self.assertEqual(self.message('@Outside Person hi', mentionIds=[3]).status_code, 400)
        self.assertEqual(self.message('No tag in this message', mentionIds=[2]).status_code, 400)
        accepted = self.message('@hanan shafay! Hello @Room Admin.', mentionIds=[2, 4])
        self.assertEqual(accepted.status_code, 201, accepted.json)
        self.assertEqual([row['userId'] for row in accepted.json['mentions']], [2, 4])
        db.session.delete(db.session.get(RoomMember, (self.room_id, 2)))
        db.session.commit()
        self.assertEqual(self.message('@Hanan Shafay', mentionIds=[2]).status_code, 400)
        saved = next(row for row in self.client.get(self.root).json['messages'] if row['id'] == accepted.json['id'])
        self.assertEqual(saved['mentions'][0]['name'], 'Hanan Shafay')

    def test_formatted_tags_keep_their_metadata_and_reject_partial_names(self):
        for body in ('**@Hanan Shafay** please review', '__@Hanan Shafay__',
                     '*@Hanan Shafay*', '_@Hanan Shafay_', '~@Hanan Shafay~',
                     '> **@Hanan Shafay**'):
            response = self.message(body, mentionIds=[2])
            self.assertEqual(response.status_code, 201, response.json)
            self.assertEqual(response.json['body'], body)
            self.assertEqual(response.json['mentions'], [{'userId': 2, 'name': 'Hanan Shafay'}])
        for body in ('prefix@Hanan Shafay', '**@Hanan ShafayExtra**'):
            self.assertEqual(self.message(body, mentionIds=[2]).status_code, 400)

    def test_invalid_metadata_and_existing_permissions(self):
        for value in (True, 0, -1, '1', 2**40):
            self.assertEqual(self.message(replyToId=value).status_code, 400, value)
        for value in ('2', {}, [True], [0], [2, 2], list(range(1, 22))):
            self.assertEqual(self.message('@Hanan Shafay', mentionIds=value).status_code, 400, value)
        group = self.write(self.base + '/groups', {'name': 'Planning'}).json
        other_root = f"/api/rooms/{self.room_id}/groups/{group['id']}/messages"
        original = self.message('Planning message', root=other_root).json
        self.settings(messagingMode='admins')
        self.sign_in(2)
        self.assertEqual(self.message(root=other_root, replyToId=original['id']).status_code, 403)
        self.assertEqual(self.message(replyToId=self.original['id']).status_code, 201)
        self.sign_in(3)
        self.assertEqual(self.message(replyToId=self.original['id']).status_code, 404)
        self.sign_in(None)
        self.assertEqual(self.message(replyToId=self.original['id']).status_code, 401)

    def test_file_captions_support_reply_and_mentions(self):
        response = self.client.post(self.root+'/upload', data={'file':(io.BytesIO(b'notes'),'notes.txt'),
            'body':'@Hanan Shafay please read', 'replyToId':str(self.original['id']), 'mentionIds':json.dumps([2])},
            headers=self.headers(), content_type='multipart/form-data')
        self.assertEqual(response.status_code, 201, response.json)
        self.assertEqual(response.json['replyTo']['id'], self.original['id'])
        self.assertEqual(response.json['mentions'][0]['userId'], 2)
        quoted_file = self.message(replyToId=response.json['id']).json
        self.assertEqual(quoted_file['replyTo']['attachmentName'], 'notes.txt')
        self.write(self.root+'/'+str(response.json['id']), method='DELETE')
        quoted_file = next(row for row in self.client.get(self.root).json['messages'] if row['id'] == quoted_file['id'])
        self.assertTrue(quoted_file['replyTo']['deleted'])
        self.assertIsNone(quoted_file['replyTo']['attachmentName'])

    def test_invalid_upload_metadata_does_not_write_a_file(self):
        for extra in ({'replyToId':'oops'}, {'mentionIds':'bad json'}, {'mentionIds':'[3]'}, {'replyToId':'999999'}):
            response = self.client.post(self.root+'/upload', data={'file':(io.BytesIO(b'notes'),'notes.txt'),
                'body':'@Outside Person', **extra}, headers=self.headers(), content_type='multipart/form-data')
            self.assertIn(response.status_code, (400, 404))
        self.assertFalse(list(Path(self.app.config['MESSAGING_UPLOAD_DIR']).glob('*')))

    def test_old_clients_still_send_and_read_messages(self):
        response = self.message('Plain old-client message')
        self.assertEqual(response.status_code, 201)
        self.assertIsNone(response.json['replyTo'])
        self.assertEqual(response.json['mentions'], [])

    def test_migration_round_trip_preserves_existing_message_content(self):
        self.message('A retained reply', replyToId=self.original['id'])
        db.session.remove()
        downgrade(directory=self.migrations, revision='f06d3241e537')
        columns = {row['name'] for row in inspect(db.engine).get_columns('room_messages')}
        self.assertNotIn('reply_to_id', columns)
        bodies = list(db.session.scalars(text('SELECT body FROM room_messages ORDER BY id')))
        self.assertEqual(bodies, ['Original message', 'A retained reply'])
        db.session.remove()
        upgrade(directory=self.migrations)
        rows = self.client.get(self.root).json['messages']
        self.assertEqual([row['body'] for row in rows], bodies)
        self.assertTrue(all(row['replyTo'] is None and row['mentions'] == [] for row in rows))
        self.assertEqual(self.message(replyToId=rows[0]['id']).status_code, 201)

