from datetime import timedelta
from unittest import TestCase
from uuid import uuid4

from sqlalchemy import select, text

from app.extensions import db, socketio
from app.models import CalendarSubscription, Room, RoomAudit, RoomMember, RoomMessage, RoomTask
from app.models.messaging import ScheduledMessage, utc_now
import test_messaging as fixtures


class RoomMembershipTest(TestCase):
    sign_in = fixtures.MessagingTest.sign_in
    headers = fixtures.MessagingTest.headers
    write = fixtures.MessagingTest.write
    send = fixtures.MessagingTest.send

    def setUp(self):
        fixtures.MessagingTest.setUp(self)
        self.leave_url = self.base + '/membership'
        self.socket = None

    def tearDown(self):
        if self.socket and self.socket.is_connected():
            self.socket.disconnect()
        fixtures.MessagingTest.tearDown(self)

    def test_leaving_preserves_shared_work_and_clears_personal_access(self):
        from app.moellim.models import UniversityRoomLink

        db.session.execute(text('PRAGMA foreign_keys = ON'))
        self.sign_in(2)
        message_id = self.send('Keep my shared message').json['id']
        db.session.add_all([
            CalendarSubscription(room_id=self.room_id, user_id=2, token_hash='a' * 64),
            UniversityRoomLink(room_id=self.room_id, user_id=2, course='Data structures'),
            UniversityRoomLink(room_id=self.room_id, user_id=1, course='Software engineering'),
            RoomTask(room_id=self.room_id, creator_id=1, assignee_id=2, title='Reassign me', description='', status='todo', priority='normal', category='general', checklist=[]),
            ScheduledMessage(group_id=self.group_id, sender_id=2, client_id=str(uuid4()),
                body='Do not send after I leave', mention_ids=[], send_at=utc_now() + timedelta(hours=1)),
            ScheduledMessage(group_id=self.group_id, sender_id=1, client_id=str(uuid4()),
                body='Keep the owner queue', mention_ids=[], send_at=utc_now() + timedelta(hours=1)),
        ])
        db.session.commit()
        response = self.write(self.leave_url, method='DELETE')
        self.assertEqual(response.status_code, 200, response.json)
        self.assertTrue(response.json['left'])
        self.assertIsNone(db.session.get(RoomMember, (self.room_id, 2)))
        self.assertIsNone(db.session.get(CalendarSubscription, (self.room_id, 2)))
        self.assertEqual([row.user_id for row in db.session.scalars(select(UniversityRoomLink))], [1])
        self.assertIsNone(db.session.scalar(select(RoomTask)).assignee_id)
        self.assertEqual([row.sender_id for row in db.session.scalars(select(ScheduledMessage))], [1])
        self.assertIsNotNone(db.session.get(RoomMessage, message_id))
        self.assertIsNotNone(db.session.get(Room, self.room_id))
        self.assertIsNotNone(db.session.get(RoomMember, (self.room_id, 1)))
        self.assertEqual(db.session.scalar(select(RoomAudit).where(RoomAudit.action == 'member.leave')).actor_id, 2)
        self.assertEqual(self.client.get('/api/room').json['rooms'], [])
        self.assertEqual(self.client.get(self.base + '/workspace').status_code, 404)
        self.assertEqual(self.client.get(self.root).status_code, 404)
        self.assertEqual(self.write(self.leave_url, method='DELETE').status_code, 404)
        self.assertEqual(self.write('/api/room/join', {'token': self.token}).status_code, 200)
        self.assertIsNone(db.session.get(CalendarSubscription, (self.room_id, 2)))

    def test_owners_cannot_leave_and_archived_members_can_leave(self):
        self.assertEqual(self.write(self.leave_url, method='DELETE').status_code, 409)
        self.assertIsNotNone(db.session.get(RoomMember, (self.room_id, 1)))
        response = self.write(self.base + '/administration/archive', {'archived': True, 'reason': 'Finished'}, 'PUT')
        self.assertEqual(response.status_code, 200, response.json)
        self.sign_in(4)
        self.assertEqual(self.write(self.leave_url, method='DELETE').status_code, 200)
        self.assertIsNotNone(db.session.get(RoomMember, (self.room_id, 2)))
        self.assertIsNotNone(db.session.get(Room, self.room_id).archived_at)

    def test_authentication_csrf_and_join_approval_are_enforced(self):
        self.sign_in(3)
        self.assertEqual(self.write(self.leave_url, method='DELETE').status_code, 404)
        self.sign_in(2)
        self.assertEqual(self.client.delete(self.leave_url).status_code, 400)
        self.sign_in(1)
        response = self.write(self.base + '/settings', {'requireJoinApproval': True}, 'PATCH')
        self.assertEqual(response.status_code, 200, response.json)
        self.sign_in(2)
        self.assertEqual(self.write(self.leave_url, {'userId': 1}, 'DELETE').status_code, 200)
        self.assertIsNotNone(db.session.get(RoomMember, (self.room_id, 1)))
        self.assertEqual(self.write('/api/room/join', {'token': self.token}).status_code, 202)
        self.assertIsNone(db.session.get(RoomMember, (self.room_id, 2)))
        self.sign_in(None)
        self.assertEqual(self.write(self.leave_url, method='DELETE').status_code, 401)

    def test_departed_sockets_cannot_receive_room_changes_or_rejoin_channels(self):
        from app.messaging.events import room_changed
        self.sign_in(2)
        csrf = self.headers()['X-CSRFToken']
        self.socket = socketio.test_client(self.app, flask_test_client=self.client, auth={'csrfToken': csrf})
        self.assertTrue(self.socket.emit('room:join', {'token': self.token}, callback=True)['ok'])
        self.assertTrue(self.socket.emit('msg:join', {'roomId': self.room_id, 'groupId': self.group_id}, callback=True)['ok'])
        self.assertEqual(self.write(self.leave_url, method='DELETE').status_code, 200)
        self.socket.get_received()
        room_changed(self.room_id)
        self.assertEqual(self.socket.get_received(), [])
        self.assertFalse(self.socket.emit('msg:join', {'roomId': self.room_id, 'groupId': self.group_id}, callback=True)['ok'])
