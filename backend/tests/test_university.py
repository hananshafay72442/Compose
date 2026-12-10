from datetime import timedelta
from unittest.mock import patch
from sqlalchemy import select, func
from test_moellim import MoellimTest
from app.extensions import db
from app.models import Room, RoomDeadline, RoomAlert, RoomMember
from app.models.messaging import utc_now
from app.moellim.models import UniversityRoomLink, MoodleActivity, MoodleConnection, UniversityRoomDeadline
from app.moellim.providers import approved_site, CanvasClient
from app.moellim.client import MoodleError
from app.moellim.worker import synchronize_due

class UniversityTest(MoellimTest):
    def test_room_sharing_permissions_updates_dedup_and_privacy(self):
        self.connect_moodle()
        self.sync([self.item])
        body={'roomId':self.room_id,'course':self.item['course']}
        self.sign_in(2)
        self.assertEqual(self.write('/api/moellim/sharing',body).status_code,403)
        self.sign_in(1)
        self.assertEqual(self.write('/api/moellim/sharing',body).status_code,201)
        self.assertEqual(self.write('/api/moellim/sharing',body).status_code,201)
        self.assertEqual(db.session.scalar(select(func.count()).select_from(RoomDeadline)),1)
        deadline=db.session.scalar(select(RoomDeadline))
        self.assertIn('Moellim',deadline.title)
        self.assertNotIn('Submit your work',deadline.description)
        self.assertEqual(db.session.scalar(select(func.count()).select_from(RoomAlert)),3)
        self.sync([{**self.item,'title':'Changed'}])
        self.assertIn('Changed',db.session.get(RoomDeadline,deadline.id).title)
        self.sign_in(2)
        rows=self.client.get(f'/api/rooms/{self.room_id}/deadlines').json['deadlines']
        self.assertEqual(len(rows),1)
        self.assertNotIn(self.token_value,str(rows))
        self.sign_in(1)
        link=db.session.scalar(select(UniversityRoomLink))
        self.assertEqual(self.write(f'/api/moellim/sharing/{link.id}',{},'DELETE').status_code,200)
        self.sync([{**self.item,'title':'Not shared'}])
        self.assertIn('Changed',db.session.get(RoomDeadline,deadline.id).title)

    def test_provider_allowlist_canvas_auth_and_switch_guard(self):
        with self.assertRaises(MoodleError): approved_site('canvas','http://127.0.0.1')
        with self.assertRaises(MoodleError): approved_site('moodle','https://untrusted.example')
        with patch.object(CanvasClient,'profile',return_value={'userid':5,'fullname':'Canvas Student','username':'student'}):
            result=self.write('/api/moellim/connection',{'provider':'canvas','token':'x'*32})
        self.assertEqual(result.status_code,201)
        self.assertEqual(result.json['provider'],'canvas')
        self.assertNotIn('x'*32,str(result.json))
        self.assertEqual(self.connect_moodle().status_code,409)

    def test_canvas_courses_and_quiz_due_dates_are_normalized(self):
        client=CanvasClient('secret','https://canvas.instructure.com')
        values=[{'id':7,'name':'Student','login_id':'72442'},[{'id':3,'name':'Computing','course_code':'CS'}],[{'id':8,'name':'Quiz','is_quiz_assignment':True,'due_at':'2026-12-01T17:00:00+05:00','description':'<b>Read</b>','html_url':'https://untrusted.example'}]]
        with patch.object(client,'get',side_effect=values):
            rows=client.activities(7)
        self.assertEqual(rows[0]['kind'],'course')
        self.assertEqual(rows[1]['kind'],'quiz')
        self.assertEqual(rows[1]['due_at'].hour,12)
        self.assertEqual(rows[1]['url'],'https://canvas.instructure.com/courses/3/assignments/8')

    def test_multiple_courses_all_courses_and_combined_deadline_dedup(self):
        self.connect_moodle()
        other={**self.item,'source_key':'quiz:90','kind':'quiz','course':'Mathematics','title':'Quiz',
               'url':self.item['url'].replace('/assign/', '/quiz/').replace('id=8', 'id=90')}
        self.sync([self.item,other])
        for course in [self.item['course'],'Mathematics']:
            self.assertEqual(self.write('/api/moellim/sharing',{'roomId':self.room_id,'course':course}).status_code,201)
        self.assertEqual(db.session.scalar(select(func.count()).select_from(UniversityRoomLink)),2)
        self.assertEqual(len(self.client.get('/api/dashboard/deadlines').json['deadlines']),2)
        self.assertEqual(len(self.client.get('/api/dashboard/overview').json['deadlines']),2)
        self.assertEqual(len(self.client.get('/api/dashboard/deadlines?source=room').json['deadlines']),2)
        self.assertEqual(len(self.client.get('/api/dashboard/deadlines?source=moellim').json['deadlines']),2)
        self.assertEqual(len(self.client.get(f'/api/dashboard/deadlines?roomId={self.room_id}').json['deadlines']),2)
        self.assertEqual(len(self.client.get('/api/dashboard/deadlines?limit=1&offset=1').json['deadlines']),1)
        self.sign_in(2)
        self.assertEqual(len(self.client.get('/api/dashboard/deadlines').json['deadlines']),2)
        self.sign_in(1)
        self.assertEqual(self.write('/api/moellim/sharing',{'roomId':self.room_id,'course':'*'}).status_code,201)
        self.assertEqual(db.session.scalar(select(func.count()).select_from(UniversityRoomLink)),1)
        self.assertEqual(db.session.scalar(select(func.count()).select_from(RoomDeadline)),2)
        future={**self.item,'source_key':'assign:123','course':'A future course','title':'Future report',
                'url':self.item['url'].replace('id=8', 'id=123')}
        self.sync([self.item,other,future])
        self.assertEqual(db.session.scalar(select(func.count()).select_from(RoomDeadline)),3)
        self.assertEqual(len(self.client.get('/api/dashboard/deadlines').json['deadlines']),3)
        # The student’s own due date is canonical, including a room copy with an edited date.
        room_deadline=db.session.scalar(select(RoomDeadline))
        room_deadline.due_at+=timedelta(hours=1)
        db.session.commit()
        self.assertEqual(len(self.client.get('/api/dashboard/deadlines').json['deadlines']),3)

    def sync_as(self, user_id, rows):
        self.assertEqual(self.connect_moodle().status_code, 201)
        with patch('app.moellim.worker.Client.activities', return_value=rows):
            synchronize_due(user_id=user_id)
        self.assertIsNone(db.session.get(MoodleConnection, user_id).error)

    def test_cross_room_copies_and_submissions_match_by_module_link(self):
        self.sync_as(1, [self.item])
        self.assertEqual(self.write('/api/moellim/sharing', {'roomId': self.room_id, 'course': '*'}).status_code, 201)
        self.sign_in(3)
        token = self.write('/api/room', {'roomName': 'Second room'}).json['token']
        second_room = db.session.scalar(select(Room).where(Room.token == token)).id
        other_copy = {**self.item, 'source_key': 'web-event:59', 'url': self.item['url'] + '&extra=1#section'}
        distinct = {**self.item, 'source_key': 'assign:9', 'url': self.item['url'].replace('id=8', 'id=9')}
        self.sync_as(3, [other_copy, distinct])
        self.assertEqual(self.write('/api/moellim/sharing', {'roomId': second_room, 'course': '*'}).status_code, 201)
        self.sign_in(2)
        self.assertEqual(self.write('/api/room/join', {'token': token}).status_code, 200)

        path = '/api/dashboard/deadlines'
        first = self.client.get(path, query_string={'source': 'room', 'limit': 1}).json
        second = self.client.get(path, query_string={'source': 'room', 'limit': 1, 'offset': first['nextOffset']}).json
        self.assertIsNone(second['nextOffset'])
        self.assertEqual({first['deadlines'][0]['url'], second['deadlines'][0]['url']}, {self.item['url'], distinct['url']})
        self.assertEqual(len(self.client.get(path).json['deadlines']), 2)
        self.assertEqual(len(self.client.get('/api/dashboard/overview').json['deadlines']), 2)
        month = self.item['due_at'].strftime('%Y-%m')
        self.assertEqual(len(self.client.get(f'/api/calendar/personal?month={month}').json['items']), 2)
        self.assertEqual(len(self.client.get(path, query_string={'roomId': second_room}).json['deadlines']), 2)

        self.sync_as(2, [{**self.item, 'source_key': 'assign:1234', 'submission_state': True}])
        self.assertEqual([row['url'] for row in self.client.get(path).json['deadlines']], [distinct['url']])
        self.assertEqual(len(self.client.get(path + '?completed=true').json['deadlines']), 1)
        for room_id in (self.room_id, second_room):
            room_path = f'/api/rooms/{room_id}/deadlines'
            done = self.client.get(room_path + '?completed=true').json['deadlines']
            self.assertEqual(len(done), 1)
            self.assertFalse(done[0]['canComplete'])
            self.assertEqual(self.write(f"{room_path}/{done[0]['id']}/completion",
                                        {'completed': False}, 'PUT').status_code, 409)

    def test_late_join_hides_overdue_room_deadlines_even_after_connecting(self):
        now = utc_now()
        db.session.get(RoomMember, (self.room_id, 1)).joined_at = now - timedelta(days=2)
        db.session.commit()
        past = {**self.item, 'title': 'Old report', 'due_at': now - timedelta(days=1)}
        future = {**self.item, 'source_key': 'assign:9', 'url': self.item['url'].replace('id=8', 'id=9')}
        self.sync_as(1, [past, future])
        self.assertEqual(self.write('/api/moellim/sharing', {'roomId': self.room_id, 'course': '*'}).status_code, 201)
        deadline = db.session.scalar(select(RoomDeadline).where(RoomDeadline.due_at == past['due_at']))
        path = f'/api/rooms/{self.room_id}/deadlines'
        self.assertEqual(self.client.get(f'{path}/{deadline.id}').status_code, 200)
        self.sign_in(3)
        self.assertEqual(self.write('/api/room/join', {'token': self.token}).status_code, 200)
        for listing in (path, '/api/dashboard/deadlines', '/api/dashboard/overview'):
            self.assertEqual(len(self.client.get(listing).json['deadlines']), 1)
        self.assertEqual(self.client.get(f'{path}/{deadline.id}').status_code, 404)
        self.assertEqual(self.client.get('/api/room/search?q=Old+report&kind=deadline').json['items'], [])
        month = past['due_at'].strftime('%Y-%m')
        for calendar in ('/api/calendar/personal', self.base + '/calendar'):
            self.assertNotIn(deadline.id, {item['id'] for item in
                                         self.client.get(f'{calendar}?month={month}').json['items']})

        self.sync_as(3, [{**past, 'source_key': 'assign:999', 'submission_state': True}])
        from app.moellim.submissions import candidates
        self.assertEqual([item['url'] for item in candidates(3) if item['source_key'].startswith('shared:')],
                         [future['url']])
        self.assertEqual(self.client.get(path + '?completed=true').json['deadlines'], [])
        self.assertEqual([row['url'] for row in self.client.get('/api/dashboard/deadlines').json['deadlines']],
                         [future['url']])

    def test_existing_activity_identity_is_backfilled_by_migration(self):
        from flask_migrate import upgrade,downgrade
        self.connect_moodle()
        self.sync([self.item])
        self.write('/api/moellim/sharing',{'roomId':self.room_id,'course':self.item['course']})
        db.session.remove()
        downgrade(directory=self.migrations,revision='b93f61ac2048')
        upgrade(directory=self.migrations)
        db.session.remove()
        activity=db.session.scalar(select(MoodleActivity))
        mapping=db.session.scalar(select(UniversityRoomDeadline))
        self.assertEqual(activity.origin_key,mapping.source_key)
        self.assertIsNotNone(mapping.link_key)
        self.assertEqual(activity.link_key, mapping.link_key)
        self.assertEqual(len(self.client.get('/api/dashboard/deadlines').json['deadlines']),1)
