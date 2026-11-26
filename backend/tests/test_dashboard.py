import unittest
from datetime import timedelta

import test_messaging as fixtures
from app.extensions import db
from app.models import Room, RoomMember
from app.models.announcements import Announcements
from app.models.deadlines import RoomDeadline
from app.models.events import RoomEvent
from app.models.messaging import utc_now


class DashboardTest(unittest.TestCase):
    tearDown = fixtures.MessagingTest.tearDown
    sign_in = fixtures.MessagingTest.sign_in
    headers = fixtures.MessagingTest.headers
    write = fixtures.MessagingTest.write
    settings = fixtures.MessagingTest.settings

    def setUp(self):
        fixtures.MessagingTest.setUp(self)
        self.now = utc_now()
        self.other = Room(token='888888', room_name='Design team', owner_id=1)
        self.hidden = Room(token='999999', room_name='Private team', owner_id=3)
        db.session.add_all([self.other, self.hidden])
        db.session.flush()
        db.session.add_all([RoomMember(room_id=self.other.id, user_id=1),
                            RoomMember(room_id=self.hidden.id, user_id=3)])
        self.add_items(self.room_id, 'Team', creator=1)
        self.add_items(self.other.id, 'Design', creator=1, offset=1)
        self.add_items(self.hidden.id, 'Private', creator=3, offset=-1)
        db.session.commit()

    def add_items(self, room_id, title, creator=1, offset=0):
        db.session.add_all([
            Announcements(room_id=room_id, creator_id=creator, title=title+' update',
                          announcement='Details for '+title, created_at=self.now+timedelta(minutes=offset)),
            RoomEvent(room_id=room_id, creator_id=creator, title=title+' meeting',
                      starts_at=self.now+timedelta(days=2, minutes=offset)),
            RoomDeadline(room_id=room_id, creator_id=creator, title=title+' deadline',
                         due_at=self.now+timedelta(days=3, minutes=offset)),
        ])

    def overview(self):
        return self.client.get('/api/dashboard/overview')

    def test_combines_joined_rooms_and_keeps_types_separate(self):
        response = self.overview()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.headers['Cache-Control'], 'private, no-store')
        data = response.json
        self.assertEqual(data['roomCount'], 2)
        self.assertEqual([room['name'] for room in data['rooms']], ['Design team', 'Team'])
        self.assertEqual([room['memberCount'] for room in data['rooms']], [1, 3])
        self.assertNotIn('Private team', str(data['rooms']))
        self.assertTrue(data['asOf'].endswith('Z'))
        self.assertEqual([x['title'] for x in data['announcements']], ['Design update', 'Team update'])
        self.assertEqual([x['title'] for x in data['events']], ['Team meeting', 'Design meeting'])
        self.assertEqual([x['title'] for x in data['deadlines']], ['Team deadline', 'Design deadline'])
        self.assertEqual(data['announcements'][0]['roomName'], 'Design team')
        self.assertEqual(data['announcements'][0]['roomToken'], '888888')
        for key, field in [('announcements', 'createdAt'), ('events', 'startsAt'), ('deadlines', 'dueAt')]:
            self.assertTrue(all(x[field].endswith('Z') for x in data[key]))
            self.assertNotIn('Private', str(data[key]))

    def test_each_user_only_sees_current_memberships(self):
        self.sign_in(2)
        data = self.overview().json
        self.assertEqual(data['roomCount'], 1)
        self.assertEqual([room['token'] for room in data['rooms']], [self.token])
        self.assertEqual([x['title'] for x in data['announcements']], ['Team update'])
        self.sign_in(3)
        data = self.overview().json
        self.assertEqual(data['roomCount'], 1)
        self.assertEqual([x['title'] for x in data['events']], ['Private meeting'])
        self.sign_in(4)
        db.session.delete(db.session.get(RoomMember, (self.room_id, 4)))
        db.session.commit()
        data = self.overview().json
        self.assertTrue(data.pop('asOf').endswith('Z'))
        self.assertEqual(data, {'roomCount': 0, 'rooms': [], 'announcements': [], 'events': [], 'deadlines': []})

    def test_membership_revocation_immediately_removes_all_room_items(self):
        self.assertEqual(len(self.overview().json['announcements']), 2)
        db.session.delete(db.session.get(RoomMember, (self.other.id, 1)))
        db.session.commit()
        data = self.overview().json
        self.assertEqual(data['roomCount'], 1)
        for key in ('announcements', 'events', 'deadlines'):
            self.assertEqual(len(data[key]), 1)
            self.assertEqual(data[key][0]['roomToken'], self.token)

    def test_excludes_past_cancelled_and_completed_but_keeps_overdue_work(self):
        db.session.add_all([
            RoomEvent(room_id=self.room_id, creator_id=1, title='Past', starts_at=self.now-timedelta(days=1)),
            RoomEvent(room_id=self.room_id, creator_id=1, title='Cancelled', starts_at=self.now+timedelta(hours=1), cancelled_at=self.now),
            RoomDeadline(room_id=self.room_id, creator_id=1, title='Finished', due_at=self.now-timedelta(days=2), completed_at=self.now),
            RoomDeadline(room_id=self.room_id, creator_id=1, title='Still due', due_at=self.now-timedelta(days=1)),
        ])
        db.session.commit()
        data = self.overview().json
        self.assertEqual(len(data['events']), 2)
        self.assertEqual(data['deadlines'][0]['title'], 'Still due')
        self.assertTrue(data['deadlines'][0]['overdue'])
        self.assertFalse(data['deadlines'][1]['overdue'])
        self.assertNotIn('Finished', str(data['deadlines']))

    def test_previews_are_bounded_and_ordered_across_rooms(self):
        for i in range(8):
            self.add_items(self.room_id, f'Extra {i}', offset=10+i)
        db.session.commit()
        data = self.overview().json
        for key in ('announcements', 'events', 'deadlines'):
            self.assertEqual(len(data[key]), 5)
            self.assertEqual(len({x['id'] for x in data[key]}), 5)
        self.assertEqual(data['announcements'][0]['title'], 'Extra 7 update')
        self.assertEqual(data['events'][0]['title'], 'Team meeting')
        self.assertEqual(data['deadlines'][0]['title'], 'Team deadline')

    def test_requires_a_valid_session_and_never_caches_private_data(self):
        for user_id in (None, 999):
            self.sign_in(user_id)
            response = self.overview()
            self.assertEqual(response.status_code, 401)
            self.assertEqual(response.headers['Cache-Control'], 'private, no-store')
            self.assertNotIn('announcements', response.json)
