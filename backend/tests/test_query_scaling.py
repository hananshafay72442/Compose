"""Small isolated fixtures test query growth and visibility, without live traffic."""
import unittest
from uuid import uuid4

from sqlalchemy import event

from app.extensions import db
from app.models import Resource, ResourceFolder, Room, RoomMember, RoomMessage
from app.rooms.services import list_rooms
import test_messaging as fixtures


class QueryScalingTest(unittest.TestCase):
    setUp = fixtures.MessagingTest.setUp
    tearDown = fixtures.MessagingTest.tearDown
    sign_in = fixtures.MessagingTest.sign_in
    headers = fixtures.MessagingTest.headers
    write = fixtures.MessagingTest.write

    def test_room_counts_include_every_member_but_only_visible_rooms(self):
        second = Room(token='111111', room_name='Second', owner_id=2)
        unrelated = Room(token='222222', room_name='Private', owner_id=3)
        db.session.add_all([second, unrelated])
        db.session.flush()
        db.session.add_all([
            RoomMember(room_id=second.id, user_id=1),
            RoomMember(room_id=second.id, user_id=2),
            RoomMember(room_id=unrelated.id, user_id=3),
        ])
        db.session.commit()
        rooms = list_rooms(1)
        self.assertEqual([row['token'] for row in rooms], ['111111', self.token])
        self.assertEqual([row['memberCount'] for row in rooms], [2, 3])
        self.assertEqual([row['memberCount'] for row in list_rooms(3)], [1])
        self.assertEqual(list_rooms(9999), [])

    def add_shares(self, sources):
        db.session.add_all([
            RoomMessage(room_id=self.room_id, group_id=self.group_id, sender_id=1,
                        kind='share', body='Shared reference', client_id=str(uuid4()), work_source=source)
            for source in sources
        ])
        db.session.commit()
        db.session.remove()

    def test_fifty_distinct_shared_items_use_one_source_query_per_page(self):
        folders = [ResourceFolder(room_id=self.room_id, creator_id=1, name=f'Folder {i}')
                   for i in range(50)]
        db.session.add_all(folders)
        db.session.flush()
        expected = {folder.id for folder in folders}
        self.add_shares([{'kind': 'folder', 'id': folder.id} for folder in folders])
        statements = []

        def capture(_connection, _cursor, statement, _parameters, _context, _many):
            if 'FROM resource_folders' in statement:
                statements.append(statement)

        event.listen(db.engine, 'before_cursor_execute', capture)
        try:
            history = self.client.get(self.root)
            self.assertEqual(history.status_code, 200)
            self.assertEqual({row['source']['id'] for row in history.json['messages']}, expected)
            self.assertEqual(len(statements), 1)
            statements.clear()
            search = self.client.get(self.root + '/search?q=reference')
            self.assertEqual(search.status_code, 200)
            self.assertEqual(len(search.json['messages']), 25)
            self.assertTrue(all(row['source'] for row in search.json['messages']))
            self.assertEqual(len(statements), 1)
        finally:
            event.remove(db.engine, 'before_cursor_execute', capture)

    def test_batched_shares_hide_foreign_pending_and_missing_sources(self):
        other = Room(token='333333', room_name='Other room', owner_id=3)
        db.session.add(other)
        db.session.flush()
        foreign = ResourceFolder(room_id=other.id, creator_id=3, name='Private folder')
        pending = Resource(room_id=self.room_id, author_id=2, title='Pending resource',
                           kind='note', status='pending')
        db.session.add_all([foreign, pending])
        db.session.flush()
        self.add_shares([
            {'kind': 'folder', 'id': foreign.id},
            {'kind': 'resource', 'id': pending.id},
            {'kind': 'folder', 'id': 999999},
        ])
        for path in (self.root, self.root + '/search?q=reference'):
            response = self.client.get(path)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(len(response.json['messages']), 3)
            self.assertTrue(all(row['source'] is None for row in response.json['messages']))

    def test_pulse_and_activity_batch_sources_and_preserve_visibility(self):
        from app.models import Contribution, RoomAudit
        from app.models.messaging import utc_now
        other = Room(token='444444', room_name='Other', owner_id=3)
        db.session.add(other)
        db.session.flush()
        public = [Resource(room_id=self.room_id, author_id=1, title=f'Resource {i}',
                           kind='note', status='published') for i in range(45)]
        pending = Resource(room_id=self.room_id, author_id=1, title='Pending',
                           kind='note', status='pending')
        foreign = Resource(room_id=other.id, author_id=3, title='Foreign',
                           kind='note', status='published')
        db.session.add_all([*public, pending, foreign])
        db.session.flush()
        public_ids = {r.id for r in public}
        all_ids = [r.id for r in [*public, pending, foreign]] + [999999]
        now = utc_now()
        for rid in all_ids:
            db.session.add(Contribution(room_id=self.room_id, user_id=1, kind='resource',
                source_id=rid, title='Recorded activity', credit_key=f'test:{rid}', created_at=now))
            db.session.add(RoomAudit(room_id=self.room_id, actor_id=1, action='resource.upload',
                target_type='resource', target_id=rid, reason='Test activity', created_at=now))
        db.session.commit()
        db.session.remove()
        statements = []
        def capture(_connection, _cursor, statement, _parameters, _context, _many):
            if 'FROM room_resources' in statement:
                statements.append(statement)
        event.listen(db.engine, 'before_cursor_execute', capture)
        try:
            pulse = self.client.get(self.base + '/pulse?kind=resource')
            self.assertEqual(pulse.status_code, 200)
            self.assertEqual(pulse.json['total'], 48)
            self.assertEqual(len(pulse.json['items']), 48)
            self.assertEqual({x['source']['id'] for x in pulse.json['items'] if x['source']}, public_ids)
            self.assertEqual(len(statements), 1)
            statements.clear()
            activity = self.client.get(self.base + '/activity')
            self.assertEqual(activity.status_code, 200)
            self.assertEqual({x['source']['id'] for x in activity.json['items']}, public_ids)
            self.assertEqual(len(statements), 1)
            self.sign_in(3)
            self.assertEqual(self.client.get(self.base + '/pulse').status_code, 404)
            self.assertEqual(self.client.get(self.base + '/activity').status_code, 404)
        finally:
            event.remove(db.engine, 'before_cursor_execute', capture)

    def test_history_pagination_and_numeric_filters(self):
        from app.models import RoomAudit
        resource = Resource(room_id=self.room_id, author_id=1, title='Shared',
                            kind='note', status='published')
        db.session.add(resource)
        db.session.flush()
        db.session.add_all([RoomAudit(room_id=self.room_id, actor_id=1, action='resource.edit',
            target_type='resource', target_id=resource.id, reason='Test') for _ in range(205)])
        db.session.commit()
        first = self.client.get(self.base + '/activity').json
        self.assertEqual(len(first['items']), 200)
        second = self.client.get(self.base + '/activity?before=' + str(first['nextCursor'])).json
        self.assertEqual(len(second['items']), 5)
        self.assertIsNone(second['nextCursor'])
        self.assertFalse({x['id'] for x in first['items']} & {x['id'] for x in second['items']})
        for suffix in ('/pulse?member=999999999999999999999999999999',
                       '/activity?before=999999999999999999999999999999',
                       '/search?author=-1', '/search?to=9999-12-31'):
            self.assertEqual(self.client.get(self.base + suffix).status_code, 400)

    def test_workspace_batches_shared_previews_and_reuses_members(self):
        from app.models import RoomGroup
        groups = [RoomGroup(room_id=self.room_id, name=f'Group {i}') for i in range(6)]
        notes = [Resource(room_id=self.room_id, author_id=1, title=f'Note {i}',
                          kind='note', content='x' * 10000) for i in range(6)]
        db.session.add_all(groups + notes)
        db.session.flush()
        for group, note in zip(groups, notes):
            db.session.add(RoomMessage(room_id=self.room_id, group_id=group.id, sender_id=1,
                                       kind='share', work_source={'kind': 'resource', 'id': note.id}))
        db.session.commit()
        db.session.remove()
        statements = []

        def capture(conn, cursor, statement, params, context, many):
            statements.append(statement)

        event.listen(db.engine, 'before_cursor_execute', capture)
        try:
            response = self.client.get(self.base + '/workspace')
            self.assertEqual(response.status_code, 200)
            data = response.json
            self.assertEqual(data['room']['memberCount'], len(data['members']))
            self.assertEqual([g['lastMessage']['text'] for g in data['groups'][1:]],
                             [f'Shared resource: Note {i}' for i in range(6)])
            sources = [sql for sql in statements if 'FROM room_resources' in sql]
            self.assertEqual(len(sources), 1)
            self.assertNotIn('room_resources.content', sources[0])
            self.assertFalse(any('count(' in sql and 'FROM room_members' in sql for sql in statements))
            self.assertEqual(sum('FROM users' in sql and 'users.password_hash' in sql for sql in statements), 1)
        finally:
            event.remove(db.engine, 'before_cursor_execute', capture)
