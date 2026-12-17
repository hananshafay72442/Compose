import unittest
from unittest.mock import patch
from datetime import datetime, timedelta, timezone

from flask_migrate import downgrade, upgrade
from sqlalchemy import func, inspect, select, text

import test_messaging as fixtures
from app.extensions import db
from app.models import RoomDeadline
from app.models.events import RoomEvent


class DeadlinesTest(unittest.TestCase):
    tearDown = fixtures.MessagingTest.tearDown
    sign_in = fixtures.MessagingTest.sign_in
    headers = fixtures.MessagingTest.headers
    write = fixtures.MessagingTest.write
    settings = fixtures.MessagingTest.settings

    def setUp(self):
        fixtures.MessagingTest.setUp(self)
        self.url = f'/api/rooms/{self.room_id}/deadlines'
        self.due = (datetime.now(timezone.utc) + timedelta(days=2)).replace(microsecond=0)

    def create(self, **extra):
        return self.write(self.url, {'title': 'Submit report', 'description': 'Final PDF',
                                    'dueAt': self.due.isoformat(), **extra})

    def test_event_expires_without_completing_or_displacing_normal_deadlines(self):
        event = self.create(title='Guest lecture', isEvent=True).json
        normal = self.create().json
        self.assertFalse(normal['isEvent'])
        path = f'{self.url}/{event["id"]}'
        self.assertTrue(self.write(path, {'title': 'Talk'}, 'PATCH').json['isEvent'])
        self.assertEqual(self.write(path, {'isEvent': 1}, 'PATCH').status_code, 400)
        self.assertTrue(next(row for row in self.client.get('/api/dashboard/overview').json['deadlines']
                             if row['id'] == event['id'])['isEvent'])
        now = self.due.replace(tzinfo=None)
        with patch('app.deadlines.routes.utc_now', return_value=now), \
             patch('app.dashboard.utc_now', return_value=now), \
             patch('app.events.routes.utc_now', return_value=now):
            for url in (self.url, '/api/dashboard/deadlines', '/api/dashboard/overview'):
                self.assertEqual([d['id'] for d in self.client.get(url).json['deadlines']], [normal['id']])
            for url in (self.url, '/api/dashboard/deadlines'):
                past, = self.client.get(url + '?completed=true').json['deadlines']
                self.assertEqual(past['id'], event['id'])
                self.assertFalse(past['completed'])
                self.assertIsNone(past['completedAt'])
            self.assertEqual([d['id'] for d in self.client.get('/api/events/schedule').json['items']], [normal['id']])
            calendar = self.client.get('/api/calendar/personal?month=' + now.strftime('%Y-%m')).json['items']
            self.assertEqual([i['title'] for i in calendar if i['isEvent']], ['Talk'])
            self.assertFalse(self.write(path, {'isEvent': False}, 'PATCH').json['isEvent'])
            self.assertEqual(len(self.client.get(self.url).json['deadlines']), 2)

    def test_event_option_is_independent_of_all_day(self):
        event = self.create(isEvent=True, dueAt=None, dueDate=self.due.date().isoformat(), dueTimezone='Asia/Karachi').json
        self.assertTrue(event['isEvent'])
        end = datetime.fromisoformat(event['dueAt'][:-1])
        self.assertEqual(end.hour, 18)
        with patch('app.deadlines.routes.utc_now', return_value=end - timedelta(hours=1)):
            self.assertEqual(len(self.client.get(self.url).json['deadlines']), 1)
        with patch('app.deadlines.routes.utc_now', return_value=end):
            self.assertEqual(self.client.get(self.url).json['deadlines'], [])

    def test_independent_storage_and_persistence(self):
        event = self.write('/api/events', {'roomToken': self.token, 'title': 'Meeting',
            'startsAt': self.due.isoformat(), 'durationMinutes': 30})
        self.assertEqual(event.status_code, 201)
        created = self.create()
        self.assertEqual(created.status_code, 201, created.json)
        self.assertTrue(created.json['canEdit'])
        self.assertFalse(created.json['completed'])
        db.session.remove()
        self.assertEqual(self.client.get(self.url).json['deadlines'][0]['id'], created.json['id'])
        self.assertEqual([row['title'] for row in self.client.get('/api/events').json['events']], ['Meeting'])
        self.assertEqual(db.session.scalar(select(func.count()).select_from(RoomDeadline)), 1)
        self.assertEqual(db.session.scalar(select(func.count()).select_from(RoomEvent)), 1)
        self.write(f'{self.url}/{created.json["id"]}', method='DELETE')
        self.assertEqual(len(self.client.get('/api/events').json['events']), 1)

    def test_private_calendar_subscription(self):
        from urllib.parse import urlsplit
        from app.models import CalendarSubscription
        self.create(title='Report, part; one')
        path = f'/api/calendar/rooms/{self.token}/subscription'
        self.assertFalse(self.client.get(path).json['enabled'])
        self.sign_in(3)
        self.assertEqual(self.write(path, {}).status_code, 404)
        self.sign_in(1)
        result = self.write(path, {})
        self.assertEqual(result.status_code, 200, result.json)
        feed_path = urlsplit(result.json['url']).path
        record = db.session.get(CalendarSubscription, (self.room_id, 1))
        self.assertNotIn(record.token_hash, feed_path)
        self.sign_in(None)
        feed = self.client.get(feed_path)
        self.assertEqual(feed.status_code, 200)
        self.assertIn('text/calendar', feed.content_type)
        self.assertIn(r'SUMMARY:Report\, part\; one', feed.get_data(as_text=True))
        self.sign_in(1)
        replacement = urlsplit(self.write(path, {}).json['url']).path
        self.assertEqual(self.client.get(feed_path).status_code, 404)
        self.assertEqual(self.client.get(replacement).status_code, 200)
        self.write(path, method='DELETE')
        self.assertEqual(self.client.get(replacement).status_code, 404)

    def test_shared_deadline_calendar_and_dashboard(self):
        created = self.create()
        self.assertEqual(created.status_code, 201)
        row = created.json
        month = self.due.strftime('%Y-%m')
        calendar = f'/api/room/{self.token}/calendar?month={month}&zone=UTC'
        self.assertEqual(self.client.get(calendar).json['items'][0]['id'], row['id'])
        self.assertEqual(self.client.get('/api/dashboard/deadlines').json['deadlines'][0]['id'], row['id'])
        self.write(f'{self.url}/{row["id"]}', {'completed': True}, 'PATCH')
        self.assertTrue(self.client.get(calendar).json['items'][0]['completed'])
        self.assertEqual(self.client.get('/api/dashboard/deadlines').json['deadlines'], [])
        self.assertEqual(self.client.get('/api/dashboard/deadlines?completed=true').json['deadlines'][0]['id'], row['id'])
        self.sign_in(3)
        self.assertEqual(self.client.get('/api/dashboard/deadlines').json['deadlines'], [])
        self.sign_in(1)
        self.write(f'{self.url}/{row["id"]}', method='DELETE')
        self.assertEqual(self.client.get(calendar).json['items'], [])

    def test_create_edit_complete_reopen_delete(self):
        row = self.create().json
        path = f'{self.url}/{row["id"]}'
        updated = self.write(path, {'title': ' Revised report ', 'description': ' Updated '}, 'PATCH')
        self.assertEqual(updated.json['title'], 'Revised report')
        self.assertEqual(updated.json['description'], 'Updated')
        self.assertEqual(updated.json['dueAt'], row['dueAt'])
        done = self.write(path, {'completed': True}, 'PATCH')
        self.assertTrue(done.json['completed'])
        self.assertIsNotNone(done.json['completedAt'])
        self.assertEqual(self.client.get(self.url).json['deadlines'], [])
        self.assertEqual(self.client.get(self.url+'?completed=true').json['deadlines'][0]['id'], row['id'])
        self.assertFalse(self.write(path, {'completed': False}, 'PATCH').json['completed'])
        self.assertEqual(self.write(path, method='DELETE').status_code, 200)
        self.assertEqual(self.client.get(self.url).json['deadlines'], [])

    def test_membership_and_cross_room_isolation(self):
        path = f'{self.url}/{self.create().json["id"]}'
        self.sign_in(3)
        self.assertEqual(self.client.get(self.url).status_code, 404)
        self.assertEqual(self.create().status_code, 404)
        self.assertEqual(self.write(path, {'completed': True}, 'PATCH').status_code, 404)
        self.assertEqual(self.write(path, method='DELETE').status_code, 404)
        other = self.write('/api/room', {'roomName': 'Other room'}).json
        other_id = self.client.get('/api/room/'+other['token']+'/workspace').json['room']['id']
        other_path = f'/api/rooms/{other_id}/deadlines/{path.rsplit("/",1)[1]}'
        self.assertEqual(self.write(other_path, {'title': 'Wrong room'}, 'PATCH').status_code, 404)
        self.assertEqual(self.write(other_path, method='DELETE').status_code, 404)
        self.sign_in(None)
        self.assertEqual(self.client.get(self.url).status_code, 401)
        self.assertEqual(self.create().status_code, 401)

    def test_only_creator_or_admin_can_mutate(self):
        row = self.create().json
        path = f'{self.url}/{row["id"]}'
        self.sign_in(2)
        self.assertFalse(self.client.get(self.url).json['deadlines'][0]['canEdit'])
        for data in ({'title': 'Other title'}, {'completed': True}):
            self.assertEqual(self.write(path, data, 'PATCH').status_code, 403)
        self.assertEqual(self.write(path, method='DELETE').status_code, 403)
        self.sign_in(4)
        self.assertTrue(self.client.get(self.url).json['deadlines'][0]['canEdit'])
        self.assertEqual(self.write(path, {'title': 'Admin correction'}, 'PATCH').status_code, 200)
        self.sign_in(1)
        self.assertEqual(self.write(path, method='DELETE').status_code, 200)

    def test_deadline_creation_respects_room_policy(self):
        self.settings(eventCreationMode='admins')
        self.sign_in(2)
        self.assertEqual(self.write('/api/events', {'roomToken': self.token, 'title': 'Meeting',
            'startsAt': self.due.isoformat(), 'durationMinutes': 30}).status_code, 403)
        self.assertEqual(self.create().status_code, 403)
        self.sign_in(1)
        self.assertEqual(self.create().status_code, 201)

    def test_validation_timezone_and_protected_fields(self):
        invalid = [{'title': ' '}, {'title': True}, {'title': 'x'*151}, {'description': []},
                   {'description': 'x'*3001}, {'dueAt': 'bad'}, {'dueAt': None},
                   {'dueAt': self.due.replace(tzinfo=None).isoformat()},
                   {'dueAt': (self.due-timedelta(days=3)).isoformat()},
                   {'dueAt': (self.due+timedelta(days=366*6)).isoformat()},
                   {'completed': 'true'}, {'creator_id': 2}, {'roomId': 999}]
        for extra in invalid:
            self.assertEqual(self.create(**extra).status_code, 400, extra)
        self.assertEqual(self.write(self.url, []).status_code, 400)
        value = self.due.astimezone(timezone(timedelta(hours=5)))
        row = self.create(dueAt=value.isoformat()).json
        self.assertEqual(row['dueAt'], self.due.replace(tzinfo=None).isoformat()+'Z')
        self.assertEqual(self.write(f'{self.url}/{row["id"]}', {}, 'PATCH').status_code, 400)
        self.assertEqual(self.client.post(self.url, json={}).status_code, 400)  # CSRF still required.

    def test_overdue_deadline_can_be_completed_or_edited(self):
        row = self.create().json
        record = db.session.get(RoomDeadline, row['id'])
        record.due_at = datetime.now(timezone.utc).replace(tzinfo=None)-timedelta(days=1)
        db.session.commit()
        self.assertEqual(self.write(f'{self.url}/{row["id"]}', {'title':'Still due'}, 'PATCH').status_code, 200)
        self.assertEqual(self.write(f'{self.url}/{row["id"]}', {'completed':True}, 'PATCH').status_code, 200)

    def test_pagination_and_cache_privacy(self):
        for i in range(4): self.create(title=f'Deadline {i}', dueAt=(self.due+timedelta(hours=i)).isoformat())
        response = self.client.get(self.url+'?limit=2')
        first = response.json
        self.assertEqual(response.headers['Cache-Control'], 'private, no-store')
        self.assertEqual(first['nextOffset'], 2)
        second = self.client.get(self.url+'?limit=2&offset=2').json
        self.assertIsNone(second['nextOffset'])
        self.assertFalse({row['id'] for row in first['deadlines']} & {row['id'] for row in second['deadlines']})
        for query in ('limit=0', 'limit=101', 'offset=-1', 'offset=bad', 'completed=bad'):
            self.assertEqual(self.client.get(self.url+'?'+query).status_code, 400, query)

    def test_migration_upgrade_and_downgrade_preserve_events(self):
        self.write('/api/events', {'roomToken':self.token, 'title':'Retained meeting',
            'startsAt':self.due.isoformat(), 'durationMinutes':30})
        downgrade(directory=self.migrations, revision='5dcc74b79da3')
        self.assertNotIn('room_deadlines', inspect(db.engine).get_table_names())
        self.assertEqual(db.session.scalar(text('SELECT title FROM room_events')), 'Retained meeting')
        upgrade(directory=self.migrations)
        self.assertEqual(len(self.client.get('/api/events').json['events']), 1)
        self.assertIn('room_deadlines', inspect(db.engine).get_table_names())
        self.assertEqual(self.client.get(self.url).json['deadlines'], [])
        self.assertEqual(self.create().status_code, 201)

