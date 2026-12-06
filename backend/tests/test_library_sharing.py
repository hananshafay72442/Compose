import io
import json
import unittest
from datetime import timedelta
from uuid import uuid4
from sqlalchemy import select, func, inspect
from app.extensions import db
from app.models import Resource, ResourceChunk, ResourceFile, ResourceFolder, RoomMessage, Announcements, RoomDeadline
from app.models.messaging import utc_now
from app.rooms.moderation_services import storage_total
import test_messaging as fixtures


class LibrarySharingTest(unittest.TestCase):
    setUp = fixtures.MessagingTest.setUp
    tearDown = fixtures.MessagingTest.tearDown
    sign_in = fixtures.MessagingTest.sign_in
    headers = fixtures.MessagingTest.headers
    write = fixtures.MessagingTest.write
    settings = fixtures.MessagingTest.settings

    def folder(self, name, parent=None):
        r = self.write(self.base+'/resource-folders', {'name': name, 'parentId': parent})
        self.assertEqual(r.status_code, 201, r.json)
        return r.json['id']

    def upload_resource(self, folder=None):
        result = self.client.post(self.base+'/resources', data={'metadata': json.dumps({'kind': 'file', 'title': 'Lecture handout', 'folderId': folder}), 'file': (io.BytesIO(b'one stored copy'), 'handout.txt')}, headers=self.headers(), content_type='multipart/form-data')
        self.assertEqual(result.status_code, 201, result.json)
        return result.json

    def operation(self, action, items, **extra):
        return self.write(self.base+'/library/operations', {'action': action, 'items': items, 'requestId': str(uuid4()), **extra})

    def share(self, source=None, **extra):
        return self.write(self.root+'/share', {'source': source, 'clientId': str(uuid4()), **extra})

    def test_file_copies_share_bytes_and_survive_original_deletion(self):
        original = self.upload_resource()
        before = storage_total(self.room_id)
        item = {'kind': 'resource', 'id': original['id']}
        request = {'action': 'copy', 'items': [item], 'destinationId': None, 'requestId': str(uuid4())}
        copied = self.write(self.base+'/library/operations', request)
        self.assertEqual(copied.status_code, 200, copied.json)
        copy_id = copied.json['items'][0]['id']
        self.assertEqual(db.session.get(Resource, copy_id).title, 'Copy of Lecture handout')
        self.assertEqual(self.write(self.base+'/library/operations', request).json, copied.json)
        self.assertEqual(db.session.scalar(select(func.count()).select_from(Resource)), 2)
        self.assertEqual(db.session.scalar(select(func.count()).select_from(ResourceChunk)), 1)
        self.assertEqual(db.session.scalar(select(func.count()).select_from(ResourceFile)), 1)
        self.assertEqual(storage_total(self.room_id), before)
        self.assertEqual(self.operation('delete', [item]).status_code, 200)
        self.assertEqual(self.client.get(self.base+f'/resources/{copy_id}/file').data, b'one stored copy')
        self.assertEqual(self.operation('delete', [{'kind': 'resource', 'id': copy_id}]).status_code, 200)
        self.assertEqual(db.session.scalar(select(func.count()).select_from(ResourceChunk)), 0)
        self.assertEqual(storage_total(self.room_id), 0)

    def test_recursive_copy_move_rename_and_overlapping_selection(self):
        root = self.folder('Coursework'); child = self.folder('Week 1', root); dest = self.folder('Destination')
        resource = self.upload_resource(child)
        response = self.operation('copy', [{'kind': 'folder', 'id': root}, {'kind': 'folder', 'id': child}, {'kind': 'resource', 'id': resource['id']}], destinationId=dest)
        self.assertEqual(response.status_code, 200, response.json)
        self.assertEqual(len(response.json['items']), 1)
        self.assertEqual(db.session.scalar(select(func.count()).select_from(Resource)), 2)
        self.assertEqual(db.session.scalar(select(func.count()).select_from(ResourceChunk)), 1)
        self.assertEqual(self.operation('move', [{'kind': 'folder', 'id': root}], destinationId=child).status_code, 400)
        self.assertEqual(self.operation('copy', [{'kind': 'folder', 'id': root}], destinationId=child).status_code, 400)
        self.assertIsNone(db.session.get(ResourceFolder, root).parent_id)
        self.assertEqual(self.operation('rename', [{'kind': 'folder', 'id': root}], name='Semester').status_code, 200)
        self.assertEqual(self.operation('move', [{'kind': 'folder', 'id': root}], destinationId=dest).status_code, 200)
        self.assertEqual(db.session.get(ResourceFolder, root).parent_id, dest)
        self.assertEqual(self.operation('delete', [{'kind': 'folder', 'id': dest}]).status_code, 200)
        self.assertEqual(db.session.scalar(select(func.count()).select_from(Resource)), 0)
        self.assertEqual(db.session.scalar(select(func.count()).select_from(ResourceFile)), 0)

    def test_folder_copy_collision_and_move_collision_are_safe(self):
        first = self.folder('Notes'); dest = self.folder('Destination'); self.folder('Notes', dest)
        moved = self.operation('move', [{'kind': 'folder', 'id': first}], destinationId=dest)
        self.assertEqual(moved.status_code, 409)
        copied = self.operation('copy', [{'kind': 'folder', 'id': first}], destinationId=dest)
        self.assertEqual(copied.status_code, 200, copied.json)
        self.assertEqual(db.session.get(ResourceFolder, copied.json['items'][0]['id']).name, 'Copy of Notes')

    def test_permission_checks_cover_descendants_and_other_rooms(self):
        owned = self.folder('Owner notes'); resource = self.upload_resource(owned)
        self.sign_in(2)
        self.assertEqual(self.operation('delete', [{'kind': 'folder', 'id': owned}]).status_code, 403)
        self.assertEqual(self.operation('move', [{'kind': 'resource', 'id': resource['id']}], destinationId=None).status_code, 403)
        self.assertEqual(self.operation('copy', [{'kind': 'folder', 'id': owned}], destinationId=None).status_code, 200)
        self.sign_in(3)
        self.assertEqual(self.share({'kind': 'folder', 'id': owned}).status_code, 404)
        self.assertEqual(self.operation('copy', [{'kind': 'folder', 'id': owned}]).status_code, 404)
        self.sign_in(1)
        other = self.write('/api/room', {'roomName': 'Other'}).json['token']
        foreign = self.write('/api/room/'+other+'/resource-folders', {'name': 'Other'}).json['id']
        self.assertEqual(self.operation('move', [{'kind': 'folder', 'id': owned}], destinationId=foreign).status_code, 404)
        self.assertEqual(self.share({'kind': 'folder', 'id': foreign}).status_code, 404)

    def test_private_resources_and_upload_approval_cannot_be_bypassed_by_copy_or_share(self):
        folder = self.folder('Shared')
        self.settings(requireUploadApproval=True)
        self.sign_in(2)
        private = self.upload_resource(folder)
        self.assertEqual(private['status'], 'pending')
        self.assertEqual(self.share({'kind': 'resource', 'id': private['id']}).status_code, 404)
        copy = self.operation('copy', [{'kind': 'resource', 'id': private['id']}], destinationId=None)
        self.assertEqual(copy.status_code, 200, copy.json)
        self.assertEqual(db.session.get(Resource, copy.json['items'][0]['id']).status, 'pending')
        self.sign_in(1)
        self.assertEqual(self.write(self.base+'/members/4', {'role': 'member'}, 'PATCH').status_code, 200)
        self.sign_in(4)
        copied = self.operation('copy', [{'kind': 'folder', 'id': folder}], destinationId=None)
        self.assertEqual(copied.status_code, 200, copied.json)
        copied_folder = copied.json['items'][0]['id']
        self.assertEqual(list(db.session.scalars(select(Resource).where(Resource.folder_id == copied_folder))), [])

    def test_shares_are_references_and_handle_deleted_sources(self):
        folder = self.folder('Coursework'); resource = self.upload_resource(folder)
        payload = {'source': {'kind': 'resource', 'id': resource['id']}, 'clientId': str(uuid4())}
        shared = self.write(self.root+'/share', payload)
        self.assertEqual(shared.status_code, 201, shared.json)
        self.assertEqual(shared.json['kind'], 'share')
        self.assertIn('view=library&resource=', shared.json['source']['url'])
        self.assertEqual(self.write(self.root+'/share', payload).json['id'], shared.json['id'])
        self.assertEqual(db.session.scalar(select(func.count()).select_from(ResourceChunk)), 1)
        group = self.write(self.base+'/groups', {'name': 'Planning'}).json['id']
        forward = self.write(self.root+f'/{shared.json["id"]}/forward', {'groupId': group, 'clientId': str(uuid4())})
        self.assertEqual(forward.status_code, 201, forward.json)
        self.assertTrue(forward.json['forwarded'])
        self.assertEqual(self.operation('delete', [{'kind': 'resource', 'id': resource['id']}]).status_code, 200)
        history = self.client.get(self.root).json['messages']
        self.assertIsNone(history[0]['source'])
        shared_folder = self.share({'kind': 'folder', 'id': folder})
        self.assertIn('folder='+str(folder), shared_folder.json['source']['url'])

    def test_create_and_share_is_atomic_and_retry_safe(self):
        request = {'clientId': str(uuid4()), 'create': {'kind': 'announcement', 'title': 'Lab update', 'announcement': 'Bring your notes'}}
        one = self.write(self.root+'/share', request)
        self.assertEqual(one.status_code, 201, one.json)
        self.assertEqual(self.write(self.root+'/share', request).json['id'], one.json['id'])
        self.assertEqual(db.session.scalar(select(func.count()).select_from(Announcements)), 1)
        deadline = self.share(create={'kind': 'deadline', 'title': 'Report', 'description': 'Final report', 'dueAt': (utc_now()+timedelta(days=2)).isoformat()+'Z'})
        self.assertEqual(deadline.status_code, 201, deadline.json)
        self.assertIn('dueAt', deadline.json['source'])
        self.assertEqual(self.share(create={'kind': 'deadline', 'title': 'Invalid', 'dueAt': 'yesterday'}).status_code, 400)
        self.assertEqual(db.session.scalar(select(func.count()).select_from(RoomDeadline)), 1)
        group = self.write(self.base + '/groups', {'name': 'Planning'}).json
        path = f"/api/rooms/{self.room_id}/groups/{group['id']}/messages/share"
        self.settings(messagingMode='admins')
        self.sign_in(2)
        rejected = self.write(path, {'clientId': str(uuid4()),
                                     'create': {'kind': 'announcement', 'title': 'Not allowed', 'announcement': 'No'}})
        self.assertEqual(rejected.status_code, 403)
        self.assertEqual(db.session.scalar(select(func.count()).select_from(Announcements)), 1)

    def test_group_chat_can_create_and_share_date_only_deadlines(self):
        response = self.share(create={
            'kind': 'deadline',
            'title': 'Date-only submission',
            'description': 'Submit before the end of the day.',
            'dueDate': '2028-12-05',
            'dueTimezone': 'Asia/Karachi',
        })
        self.assertEqual(response.status_code, 201, response.json)
        deadline = db.session.scalar(select(RoomDeadline).where(
            RoomDeadline.title == 'Date-only submission'))
        self.assertIsNotNone(deadline)
        self.assertEqual(deadline.due_date.isoformat(), '2028-12-05')
        self.assertEqual(deadline.due_timezone, 'Asia/Karachi')
        self.assertGreater(deadline.due_at, utc_now())

    def test_bulk_actions_are_atomic_and_request_ids_cannot_be_reused_for_other_actions(self):
        one = self.folder('One'); two = self.folder('Two')
        request = {'action': 'rename', 'items': [{'kind': 'folder', 'id': one}], 'name': 'Changed', 'requestId': str(uuid4())}
        self.assertEqual(self.write(self.base+'/library/operations', request).status_code, 200)
        self.assertEqual(self.write(self.base+'/library/operations', {**request, 'name': 'Other'}).status_code, 409)
        self.assertEqual(self.operation('delete', [{'kind': 'folder', 'id': two}, {'kind': 'resource', 'id': 999999}]).status_code, 404)
        self.assertIsNotNone(db.session.get(ResourceFolder, two))
        self.assertEqual(self.client.post(self.base+'/library/operations', json=request).status_code, 400)
        self.assertTrue(any(fk['referred_table']=='resource_files' for fk in inspect(db.engine).get_foreign_keys('resource_chunks')))

    def test_existing_uploaded_bytes_survive_storage_migration(self):
        from flask_migrate import downgrade, upgrade
        from sqlalchemy import text
        db.session.remove()
        downgrade(directory=self.migrations, revision='f2b83c7196de')
        db.session.execute(text("INSERT INTO room_resources (id,room_id,author_id,title,description,kind,content,tags,version,pinned,status,file_name,mime_type,size_bytes,created_at,updated_at) VALUES (501,:room,1,'Existing upload','','file','','[]','1',0,'published','original.txt','text/plain',13,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)"), {'room': self.room_id})
        db.session.execute(text('INSERT INTO resource_chunks (resource_id,number,data) VALUES (501,0,:data)'), {'data': b'original data'})
        db.session.commit()
        upgrade(directory=self.migrations)
        self.assertEqual(self.client.get(self.base+'/resources/501/file').data, b'original data')
        self.assertEqual(db.session.get(Resource, 501).file_id, 501)
        self.assertEqual(self.operation('copy', [{'kind': 'resource', 'id': 501}], destinationId=None).status_code, 200)
        self.assertEqual(db.session.scalar(select(func.count()).select_from(ResourceChunk)), 1)


    def test_bulk_move_name_conflicts_roll_back_every_folder(self):
        first = self.folder('First'); second = self.folder('Second')
        one = self.folder('Notes', first); two = self.folder('Notes', second)
        result = self.operation('move', [{'kind': 'folder', 'id': one}, {'kind': 'folder', 'id': two}], destinationId=None)
        self.assertEqual(result.status_code, 409)
        self.assertEqual(db.session.get(ResourceFolder, one).parent_id, first)
        self.assertEqual(db.session.get(ResourceFolder, two).parent_id, second)

    def test_room_deletion_cleans_shared_file_storage(self):
        from sqlalchemy import text
        db.session.execute(text('PRAGMA foreign_keys = ON'))
        resource = self.upload_resource()
        self.assertEqual(self.operation('copy', [{'kind': 'resource', 'id': resource['id']}], destinationId=None).status_code, 200)
        result = self.write(self.base, {'confirmation': 'DELETE'}, 'DELETE')
        self.assertEqual(result.status_code, 200, result.json)
        self.assertEqual(db.session.scalar(select(func.count()).select_from(ResourceFile)), 0)
        self.assertEqual(db.session.scalar(select(func.count()).select_from(ResourceChunk)), 0)
