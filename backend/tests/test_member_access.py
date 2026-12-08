from datetime import timedelta
from unittest import TestCase

from app.extensions import db
from app.models import MemberAccess, RoomAlert, RoomAudit
from app.rooms.member_access import expire_suspensions
from app.rooms.permission_policy import utc_now
from sqlalchemy import select
from test_messaging import MessagingTest as Fixtures


class MemberAccessTest(TestCase):
    setUp = Fixtures.setUp
    tearDown = Fixtures.tearDown
    sign_in = Fixtures.sign_in
    headers = Fixtures.headers
    write = Fixtures.write
    settings = Fixtures.settings
    send = Fixtures.send
    upload = Fixtures.upload

    @property
    def path(self):
        return self.base + '/permissions'

    def change(self, user, **fields):
        return self.write(f'{self.path}/members/{user}', fields, 'PATCH')

    def test_profile_override_and_legacy_upload_defaults(self):
        self.settings(allowUploads=False, requireUploadApproval=True)
        self.assertEqual(self.change(2, profile='contributor').status_code, 200)
        self.sign_in(2)
        self.assertEqual(self.upload().status_code, 202)
        self.sign_in(1)
        self.assertEqual(self.change(2, overrides={'upload_files': False}).status_code, 200)
        self.sign_in(2)
        self.assertEqual(self.upload().status_code, 403)
        self.sign_in(1)
        self.assertEqual(self.change(2, overrides={'upload_files': None}).status_code, 200)
        self.sign_in(2)
        self.assertTrue(self.client.get(self.path).json['self']['effective']['upload_files'])
        self.sign_in(4)
        self.assertEqual(self.upload().status_code, 403)

    def test_request_duplicate_review_and_notification(self):
        self.settings(allowUploads=False)
        self.sign_in(2)
        result = self.write(self.path + '/requests', {'capability': 'upload_files', 'reason': 'Project notes'})
        self.assertEqual(result.status_code, 201, result.json)
        request_path = self.path + '/requests/' + str(result.json['id'])
        self.assertEqual(self.write(self.path + '/requests', {'capability': 'upload_files'}).status_code, 409)
        self.assertEqual(self.write(request_path, {'decision': 'approve'}, 'PATCH').status_code, 403)
        self.sign_in(3)
        self.assertEqual(self.client.get(self.path).status_code, 404)
        self.sign_in(4)
        self.assertEqual(self.write(request_path, {'decision': 'approve'}, 'PATCH').status_code, 200)
        self.assertEqual(self.write(request_path, {'decision': 'reject'}, 'PATCH').status_code, 409)
        self.sign_in(2)
        self.assertEqual(self.upload().status_code, 201)
        self.assertEqual(self.client.get(self.path).json['requests'][0]['status'], 'approved')
        self.assertIsNotNone(db.session.scalar(select(RoomAlert).where(RoomAlert.user_id == 2, RoomAlert.event_key == 'permission:' + str(result.json['id']))))

    def test_suspension_general_chat_and_expiry(self):
        endpoint = self.path + '/members/2/moderate'
        self.assertEqual(self.write(endpoint, {'action': 'warn', 'reason': 'Test warning'}).status_code, 200)
        self.assertEqual(self.write(endpoint, {'action': 'suspend', 'reason': 'Test', 'minutes': 10}).status_code, 200)
        self.sign_in(2)
        self.assertEqual(self.send().status_code, 403)
        self.assertEqual(self.upload().status_code, 403)
        self.assertEqual(self.client.get(self.root).status_code, 200)
        self.assertTrue(self.client.get(self.path).json['self']['suspended'])
        state = db.session.get(MemberAccess, (self.room_id, 2))
        state.suspended_until = utc_now() - timedelta(seconds=1)
        db.session.commit()
        self.assertEqual(self.send().status_code, 201)
        expire_suspensions()
        self.assertIsNotNone(db.session.scalar(select(RoomAudit).where(RoomAudit.room_id == self.room_id, RoomAudit.action == 'moderation.expire')))

    def test_hierarchy_and_delegated_moderator(self):
        self.assertEqual(self.change(2, profile='moderator').status_code, 200)
        self.sign_in(2)
        self.assertEqual(self.change(4, overrides={'upload_files': True}).status_code, 403)
        self.assertEqual(self.write(self.path + '/members/4/moderate', {'action': 'warn', 'reason': 'Test'}).status_code, 403)
        self.assertEqual(self.write(self.base + '/administration/archive', {'archived': True, 'reason': 'Test'}, 'PUT').status_code, 403)
        self.sign_in(4)
        self.assertEqual(self.change(1, overrides={'upload_files': False}).status_code, 403)
        self.assertEqual(self.change(2, overrides={'restricted_messages': True}).status_code, 403)
        self.assertEqual(self.change(2, profile='moderator').status_code, 403)

    def test_group_and_event_permissions_and_hard_disabled_mode(self):
        self.settings(whiteboardEnabled=True, whiteboardMode='disabled', messagingMode='admins')
        self.assertEqual(self.change(2, overrides={'create_groups': True, 'restricted_messages': True, 'whiteboard': True}).status_code, 200)
        self.sign_in(2)
        group = self.write(self.base + '/groups', {'name': 'Member group'})
        self.assertEqual(group.status_code, 201, group.json)
        root = f'/api/rooms/{self.room_id}/groups/{group.json["id"]}/messages'
        self.assertEqual(self.send(root=root).status_code, 201)
        self.assertFalse(self.client.get(self.path).json['self']['effective']['whiteboard'])
        self.sign_in(1)
        self.settings(messagingMode='disabled')
        self.sign_in(2)
        self.assertEqual(self.send(root=root).status_code, 403)
        self.assertEqual(self.send().status_code, 201)
