import unittest
from datetime import timedelta
from uuid import uuid4
from unittest.mock import patch

from sqlalchemy import event
from app.extensions import db
from app.models import (
    Room, RoomMember, RoomGroup, RoomMessage, RoomDocument, Resource, ResourceFolder,
    RoomTask, RoomDeadline, Announcements, Recording, Note, MessageAttachment,
)
from app.models.messaging import utc_now
import test_messaging as fixtures


class GlobalSearchTest(unittest.TestCase):
    setUp = fixtures.MessagingTest.setUp
    tearDown = fixtures.MessagingTest.tearDown
    sign_in = fixtures.MessagingTest.sign_in
    headers = fixtures.MessagingTest.headers
    write = fixtures.MessagingTest.write
    upload = fixtures.MessagingTest.upload

    def search(self, q='Needle', kind='all'):
        response = self.client.get('/api/room/search', query_string={'q': q, 'kind': kind})
        self.assertEqual(response.status_code, 200, response.json)
        self.assertIn('no-store', response.headers['Cache-Control'])
        return response.json

    def room(self, token, name, owner, members):
        room = Room(token=token, room_name=name, owner_id=owner)
        db.session.add(room)
        db.session.flush()
        db.session.add_all(RoomMember(room_id=room.id, user_id=uid) for uid in members)
        group = RoomGroup(room_id=room.id, name='Needle discussion')
        db.session.add(group)
        db.session.flush()
        return room, group

    def message(self, room_id, group_id, text, **extra):
        return RoomMessage(room_id=room_id, group_id=group_id, sender_id=1,
                           kind='text', body=text, client_id=str(uuid4()), **extra)

    def test_requires_session_and_valid_filters(self):
        self.sign_in(None)
        self.assertEqual(self.client.get('/api/room/search?q=Needle').status_code, 401)
        self.sign_in(1)
        self.assertEqual(self.search('x'), {'items': [], 'moreKinds': []})
        for query in ({'q': 'x'*201}, {'q': 'Needle', 'kind': 'invalid'}):
            self.assertEqual(self.client.get('/api/room/search', query_string=query).status_code, 400)

    def test_cross_room_results_and_revoked_membership(self):
        other, group = self.room('111111', 'Needle project', 2, (1, 2))
        private, private_group = self.room('222222', 'Needle confidential', 3, (3,))
        db.session.add_all([
            self.message(self.room_id, self.group_id, 'Needle team message'),
            self.message(other.id, group.id, 'Needle project message'),
            self.message(private.id, private_group.id, 'Needle private message'),
            Resource(room_id=private.id, author_id=3, title='Needle private resource', kind='note'),
        ])
        db.session.commit()
        results = self.search()['items']
        self.assertEqual({row['title'] for row in results if row['kind'] == 'message'},
                         {'Needle team message', 'Needle project message'})
        self.assertFalse(any('222222' in row['url'] or 'private' in row['title'] for row in results))
        self.assertTrue(any(row['kind'] == 'room' and row['url'] == '/dashboard/rooms/111111' for row in results))
        db.session.delete(db.session.get(RoomMember, (other.id, 1)))
        db.session.commit()
        self.assertFalse(any('/111111' in row['url'] for row in self.search()['items']))
        self.sign_in(3)
        outsider_results = self.search()['items']
        self.assertTrue(outsider_results)
        self.assertTrue(all('/222222' in row['url'] for row in outsider_results))

    def test_searches_supported_content_and_hides_unpublished_deleted_items(self):
        db.session.add_all([
            RoomDocument(room_id=self.room_id, author_id=1, title='Lecture document', search_text='Needle in document body'),
            Resource(room_id=self.room_id, author_id=1, title='Needle resource', kind='note'),
            Resource(room_id=self.room_id, author_id=1, title='Needle file', kind='file', file_name='needle.pdf'),
            Resource(room_id=self.room_id, author_id=1, title='Needle pending', kind='note', status='pending'),
            ResourceFolder(room_id=self.room_id, creator_id=1, name='Needle folder'),
            RoomTask(room_id=self.room_id, creator_id=1, title='Needle task', description='', status='todo', priority='medium', category='task', checklist=[]),
            RoomDeadline(room_id=self.room_id, creator_id=1, title='Needle deadline', due_at=utc_now()+timedelta(days=1)),
            Announcements(room_id=self.room_id, creator_id=1, title='Needle update', announcement='Details'),
            self.message(self.room_id, self.group_id, 'Needle published'),
            self.message(self.room_id, self.group_id, 'Needle removed', deleted_at=utc_now()),
            self.message(self.room_id, self.group_id, 'Needle unapproved', review_status='pending'),
        ])
        recording = Recording(room_id=self.room_id, shared_by=1, external_id='search-video', title='Lecture')
        db.session.add(recording)
        db.session.flush()
        db.session.add(Note(recording_id=recording.id, author_id=1, author_name='Owner',
                            title='Needle video note', content='Notes'))
        db.session.commit()
        # Existing upload path produces a real, published attachment.
        upload = self.upload('needle-chat.txt', b'example')
        self.assertEqual(upload.status_code, 201, upload.json)
        data = self.search()['items']
        kinds = {row['kind'] for row in data}
        self.assertTrue({'document','resource','folder','file','task','deadline','announcement','message','video-note'} <= kinds)
        self.assertTrue(any(row['title'] == 'Lecture document' and 'document=' in row['url'] for row in data))
        self.assertFalse(any(word in row['title'] for row in data for word in ('pending','removed','unapproved')))
        files = self.search(kind='file')['items']
        self.assertTrue(any('view=library&resource=' in row['url'] for row in files))
        self.assertTrue(any('view=chat&group=' in row['url'] and 'message=' in row['url'] for row in files))
        self.assertTrue(all(row['kind'] == 'file' for row in files))

    def test_literal_matching_ranking_and_limits(self):
        db.session.add_all([Resource(room_id=self.room_id, author_id=1, title=f'Needle {i}', kind='note')
                            for i in range(30)])
        db.session.add_all([
            Resource(room_id=self.room_id, author_id=1, title='Needle', kind='note'),
            Resource(room_id=self.room_id, author_id=1, title='Progress 100%', kind='note'),
            Resource(room_id=self.room_id, author_id=1, title='Progress 1000', kind='note'),
        ])
        db.session.commit()
        first = self.search()
        self.assertEqual(len([row for row in first['items'] if row['kind'] == 'resource']), 6)
        self.assertIn('resource', first['moreKinds'])
        filtered = self.search(kind='resource')
        self.assertEqual(len(filtered['items']), 25)
        self.assertEqual(filtered['items'][0]['title'], 'Needle')
        self.assertIn('resource', filtered['moreKinds'])
        self.assertEqual([r['title'] for r in self.search('100%', 'resource')['items']], ['Progress 100%'])

    def test_query_count_is_bounded_as_room_count_grows(self):
        statements = []
        def capture(_conn, _cursor, statement, _params, _ctx, _many):
            if statement.lstrip().upper().startswith('SELECT'):
                statements.append(statement)
        db.session.remove()
        event.listen(db.engine, 'before_cursor_execute', capture)
        try:
            self.search()
            before = len(statements)
            self.assertLessEqual(before, 16)
            for index in range(20):
                self.room(str(300000+index), 'Needle project', 1, (1,))
            db.session.commit()
            db.session.remove()
            statements.clear()
            self.search()
            self.assertEqual(len(statements), before)
        finally:
            event.remove(db.engine, 'before_cursor_execute', capture)

    def test_global_search_budget_is_per_account_and_separate_from_room_search(self):
        with patch('app.performance_limits.monotonic', return_value=100.0):
            for _ in range(6):
                self.search('x')
            blocked = self.client.get('/api/room/search?q=x')
            self.assertEqual(blocked.status_code, 429)
            self.assertIn('no-store', blocked.headers['Cache-Control'])
            self.assertEqual(self.client.get(self.base + '/search?q=Needle').status_code, 200)
            self.sign_in(2)
            self.search('x')
