import unittest
from datetime import datetime

from sqlalchemy import select

import test_messaging as fixtures
from app.extensions import db, socketio
from app.models import RoomMember, RoomMessage
from app.models.messaging import MessageReceipt, utc_now


class ReceiptTest(unittest.TestCase):
    setUp = fixtures.MessagingTest.setUp
    tearDown = fixtures.MessagingTest.tearDown
    sign_in = fixtures.MessagingTest.sign_in
    headers = fixtures.MessagingTest.headers
    write = fixtures.MessagingTest.write
    send = fixtures.MessagingTest.send

    def mark(self, ids):
        return self.write(self.root + '/seen', {'messageIds': ids}, 'PUT')

    def test_view_is_explicit_idempotent_and_only_the_sender_sees_readers(self):
        mid = self.send().json['id']
        details = f'{self.root}/{mid}/seen'
        author = socketio.test_client(self.app, flask_test_client=self.client,
                                      auth={'csrfToken': self.headers()['X-CSRFToken']})
        self.addCleanup(author.disconnect)
        self.sign_in(2)
        reader = socketio.test_client(self.app, flask_test_client=self.client,
                                      auth={'csrfToken': self.headers()['X-CSRFToken']})
        self.addCleanup(reader.disconnect)
        self.assertFalse(self.client.get(self.root).json['messages'][0]['seenByMe'])
        self.assertEqual(self.client.get(details).status_code, 403)
        self.assertIsNone(db.session.get(MessageReceipt, (mid, 2)))
        self.assertEqual(self.mark([mid, mid]).status_code, 200)
        self.assertEqual([e['args'][0] for e in author.get_received() if e['name'] == 'msg:seen'],
                         [{'roomId': self.room_id, 'groupId': self.group_id, 'messageIds': [mid]}])
        self.assertFalse(reader.get_received())
        self.assertTrue(self.client.get(self.root).json['messages'][0]['seenByMe'])
        first = datetime(2026, 1, 1)
        db.session.get(MessageReceipt, (mid, 2)).seen_at = first
        db.session.commit()
        self.assertEqual(self.mark([mid]).status_code, 200)
        self.assertFalse(author.get_received())
        self.sign_in(4)
        self.assertFalse(self.client.get(self.root).json['messages'][0]['seenByMe'])
        self.assertEqual(self.client.get(details).status_code, 403)
        self.assertEqual(self.mark([mid]).status_code, 200)
        self.sign_in(1)
        message = self.client.get(self.root).json['messages'][0]
        self.assertTrue(message['seen'])
        self.assertNotIn('readers', message)
        self.assertNotIn('seenByMe', message)
        people = self.client.get(details).json['readers']
        self.assertEqual({person['userId'] for person in people}, {2, 4})
        self.assertIn({'userId': 2, 'name': 'Member', 'avatar': None, 'seenAt': first.isoformat() + 'Z'}, people)
        db.session.delete(db.session.get(RoomMember, (self.room_id, 2)))
        db.session.commit()
        self.assertEqual([person['userId'] for person in self.client.get(details).json['readers']], [4])
        self.sign_in(2)
        self.assertEqual(self.mark([mid]).status_code, 404)

    def test_only_publishable_incoming_messages_in_this_group_are_recorded(self):
        visible, offscreen, hidden, deleted = [self.send().json['id'] for _ in range(4)]
        other = self.write(self.base + '/groups', {'name': 'Elsewhere'}).json['id']
        other_id = self.send(root=f'/api/rooms/{self.room_id}/groups/{other}/messages').json['id']
        db.session.get(RoomMessage, hidden).review_status = 'pending'
        db.session.get(RoomMessage, deleted).deleted_at = utc_now()
        db.session.commit()
        self.sign_in(2)
        mine = self.send().json['id']
        self.assertEqual(self.mark([visible, mine, hidden, deleted, other_id, 999999]).status_code, 200)
        self.assertEqual(list(db.session.scalars(select(MessageReceipt.message_id))), [visible])
        self.sign_in(1)
        for mid in (hidden, deleted, other_id):
            self.assertEqual(self.client.get(f'{self.root}/{mid}/seen').status_code, 404)
        self.assertEqual(self.client.get(f'{self.root}/{offscreen}/seen').json, {'readers': []})
        flags = {row['id']: row.get('seen') for row in self.client.get(self.root).json['messages']}
        self.assertEqual(flags, {visible: True, offscreen: False, mine: None})

    def test_validation_and_membership(self):
        mid = self.send().json['id']
        for ids in ([], [mid] * 51, [True], [0], [-1], [2**32], ['1'], None, {}, 1):
            self.assertEqual(self.mark(ids).status_code, 400, ids)
        self.assertEqual(self.client.put(self.root + '/seen', json={'messageIds': [mid]}).status_code, 400)
        for user_id, status in ((3, 404), (None, 401)):
            self.sign_in(user_id)
            self.assertEqual(self.mark([mid]).status_code, status)
            self.assertEqual(self.client.get(f'{self.root}/{mid}/seen').status_code, status)

    def test_read_only_members_can_acknowledge_visible_messages(self):
        group_id = self.write(self.base + '/groups', {'name': 'Class news'}).json['id']
        self.root = f'/api/rooms/{self.room_id}/groups/{group_id}/messages'
        mid = self.send().json['id']
        self.write(self.base + '/settings', {'messagingMode': 'admins'}, 'PATCH')
        self.sign_in(2)
        self.assertEqual(self.send().status_code, 403)
        self.assertEqual(self.mark([mid]).status_code, 200)
        self.assertIsNotNone(db.session.get(MessageReceipt, (mid, 2)))
