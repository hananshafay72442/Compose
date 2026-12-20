import unittest
from datetime import datetime, timedelta
from unittest.mock import patch, Mock
from flask_migrate import downgrade, upgrade
from sqlalchemy import select
import test_messaging as fixtures
from app.extensions import db
from app.models import Room, RoomDeadline, RoomTask, RoomEvent, DeadlineCompletion, RoomMember
from app.models.messaging import utc_now
from app.moellim.models import MoodleActivity, UniversityRoomDeadline
from app.moellim.submissions import SubmissionStatus, assignment_path, reconcile_web
from app.notifications.deadline_schedule import window


class PersonalCalendarTest(unittest.TestCase):
    setUp = fixtures.MessagingTest.setUp
    tearDown = fixtures.MessagingTest.tearDown
    sign_in = fixtures.MessagingTest.sign_in
    headers = fixtures.MessagingTest.headers
    write = fixtures.MessagingTest.write
    settings = fixtures.MessagingTest.settings

    def add_deadline(self, title='Report', **extra):
        row = RoomDeadline(room_id=self.room_id, creator_id=1, title=title, description='',
                           due_at=datetime(2028, 12, 5, 10), **extra)
        db.session.add(row); db.session.flush()
        return row

    def calendar(self, month='2028-12', zone='Asia/Karachi'):
        return self.client.get('/api/calendar/personal', query_string=dict(month=month, zone=zone))

    def test_every_source_and_membership_privacy(self):
        self.add_deadline()
        db.session.add_all([
            RoomTask(room_id=self.room_id, creator_id=1, title='Task', description='', status='todo',
                     priority='medium', category='task', checklist=[], due_at=datetime(2028,12,5,11)),
            RoomEvent(room_id=self.room_id, creator_id=1, title='Meeting', starts_at=datetime(2028,12,5,12)),
            MoodleActivity(user_id=1, source_key='assign:7', kind='assignment', title='University',
                           course='SE', description='', url='https://example.com', due_at=datetime(2028,12,5,13))])
        db.session.commit()
        response = self.calendar()
        self.assertEqual(response.status_code, 200, response.json)
        self.assertEqual({r['kind'] for r in response.json['items']}, {'deadline','task','event','university'})
        self.sign_in(2)
        self.assertEqual(len(self.calendar().json['items']), 3)
        self.sign_in(3)
        self.assertEqual(self.calendar().json['items'], [])
        self.sign_in(None)
        self.assertEqual(self.calendar().status_code, 401)

    def test_dedup_and_completion_are_per_person_in_both_views(self):
        row = self.add_deadline()
        db.session.add(UniversityRoomDeadline(room_id=self.room_id, source_key='identity', deadline_id=row.id))
        activity = MoodleActivity(user_id=1, source_key='web-event:7', origin_key='identity',
            kind='assignment', title='Personal date', course='SE', description='', url='https://example.com',
            due_at=datetime(2028,12,6,10), completed_at=utc_now(), submitted_at=utc_now())
        db.session.add(activity); db.session.commit()
        items = self.calendar().json['items']
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]['title'], 'Personal date')
        self.assertTrue(items[0]['completed'])
        room = self.client.get(f'/api/rooms/{self.room_id}/deadlines?completed=true').json
        self.assertEqual(len(room['deadlines']),1)
        self.assertFalse(room['deadlines'][0]['canComplete'])
        self.assertEqual(self.client.get('/api/dashboard/deadlines').json['deadlines'], [])
        self.assertEqual(len(self.client.get('/api/dashboard/deadlines?completed=true').json['deadlines']),1)
        self.assertEqual(self.write(f'/api/rooms/{self.room_id}/deadlines/{row.id}/completion', {'completed':False},'PUT').status_code,409)
        self.sign_in(2)
        self.assertFalse(self.calendar().json['items'][0]['completed'])
        self.assertIsNone(db.session.get(RoomDeadline,row.id).completed_at)

    def test_manual_status_is_consistent_from_both_entry_points(self):
        row = self.add_deadline()
        db.session.add(UniversityRoomDeadline(room_id=self.room_id, source_key='identity', deadline_id=row.id))
        activity = MoodleActivity(user_id=1, source_key='assign:7', origin_key='identity',
            kind='assignment', title='University', course='SE', description='', url='https://example.com',
            due_at=row.due_at)
        db.session.add(activity); db.session.commit()
        path=f'/api/rooms/{self.room_id}/deadlines/{row.id}/completion'
        self.assertEqual(self.write(path,{'completed':True},'PUT').status_code,200)
        self.assertIsNotNone(db.session.get(MoodleActivity,activity.id).completed_at)
        self.assertEqual(self.write(f'/api/moellim/activities/{activity.id}/completion',{'completed':False},'PUT').status_code,200)
        self.assertIsNone(db.session.get(DeadlineCompletion,(row.id,1)))
        self.assertFalse(self.calendar().json['items'][0]['completed'])

    def test_date_only_stays_on_its_date_and_reminds_at_nine(self):
        response=self.write(f'/api/rooms/{self.room_id}/deadlines',dict(title='Quiz',dueDate='2028-12-05',dueTimezone='Asia/Karachi'))
        self.assertEqual(response.status_code,201,response.json)
        self.assertEqual(response.json['dueDate'],'2028-12-05')
        row=db.session.get(RoomDeadline,response.json['id'])
        self.assertEqual(row.due_at,datetime(2028,12,5,18,59,59))
        self.assertEqual(self.calendar(zone='Pacific/Honolulu').json['items'][0]['dueDate'],'2028-12-05')
        start,end=window('due_now',row.due_at,None,due_date=row.due_date,due_timezone=row.due_timezone)
        self.assertEqual(start,datetime(2028,12,5,4))
        self.assertEqual(end,datetime(2028,12,5,19))
        self.assertIsNone(window('due15',row.due_at,None,due_date=row.due_date,due_timezone=row.due_timezone))
        from app.notifications.room_alerts import generate_deadline_alerts
        from app.models import RoomAlert
        generate_deadline_alerts(1,now=start-timedelta(seconds=1))
        self.assertEqual(db.session.scalars(select(RoomAlert).where(RoomAlert.kind=='due_now')).all(),[])
        generate_deadline_alerts(1,now=start)
        self.assertEqual(len(db.session.scalars(select(RoomAlert).where(RoomAlert.kind=='due_now')).all()),1)
        for data in [dict(dueDate='2028-12-05',dueTimezone='not-a-zone'),dict(dueDate='wrong'),dict(dueDate='2028-12-05',dueAt='2028-12-05T10:00:00Z')]:
            self.assertEqual(self.write(f'/api/rooms/{self.room_id}/deadlines',dict(title='Invalid',**data)).status_code,400)

    def test_personal_subscription_export_and_revocation(self):
        self.write(f'/api/rooms/{self.room_id}/deadlines',dict(title='Quiz',dueDate='2028-12-05',dueTimezone='Asia/Karachi'))
        response=self.write('/api/calendar/personal/subscription')
        self.assertEqual(response.status_code,200,response.json)
        from urllib.parse import urlsplit
        path=urlsplit(response.json['url']).path
        content=self.client.get(path).text
        self.assertIn('DTSTART;VALUE=DATE:20281205',content)
        self.assertIn('DTEND;VALUE=DATE:20281206',content)
        self.assertNotIn('description secret',content)
        db.session.delete(db.session.get(RoomMember,(self.room_id,1)));db.session.commit()
        self.assertNotIn('BEGIN:VEVENT',self.client.get(path).text)
        self.write('/api/calendar/personal/subscription',method='DELETE')
        self.assertEqual(self.client.get(path).status_code,404)

    def test_google_activity_tracks_only_the_current_feed_and_exported_changes(self):
        from urllib.parse import urlsplit
        endpoint = '/api/calendar/personal/subscription'
        importer = {'User-Agent': 'Google-Calendar-Importer'}

        def status():
            return self.client.get(endpoint + '?details=1').json

        self.assertEqual(status(), {'enabled': False})
        created = self.write(endpoint).json
        path = urlsplit(created['url']).path
        self.client.head(path, headers=importer)
        self.client.get(path)
        self.assertEqual(status(), {'enabled': True, 'linkId': created['linkId']})

        before = utc_now() - timedelta(hours=49)
        with patch('app.calendar_feed.utc_now', return_value=before):
            self.assertEqual(self.client.get(path, headers=importer).status_code, 200)
        activity = status()
        self.assertTrue(activity['inactive'])
        self.assertFalse(activity['changesPending'])
        self.assertTrue(activity['googleFetchedAt'].endswith('Z'))

        self.add_deadline()
        db.session.commit()
        self.client.get(path, headers={'User-Agent': 'Mozilla/5.0'})
        self.assertTrue(status()['changesPending'])
        self.assertIn('SUMMARY:Report', self.client.get(path, headers=importer).text)
        self.assertFalse(status()['inactive'])
        self.assertFalse(status()['changesPending'])
        self.sign_in(2)
        self.assertEqual(status(), {'enabled': False})
        self.sign_in(1)
        replaced = self.write(endpoint).json
        self.assertNotEqual(created['linkId'], replaced['linkId'])
        self.assertEqual(self.client.get(path, headers=importer).status_code, 404)
        self.assertEqual(status(), {'enabled': True, 'linkId': replaced['linkId']})
        self.write(endpoint, method='DELETE')
        self.assertEqual(status(), {'enabled': False})

    def test_submission_parser_and_unknown_status(self):
        for css,expected in [('submissionstatussubmitted',True),('submissionstatusdraft',False),('submissionstatusreopened',False),('other',None)]:
            parser=SubmissionStatus();parser.feed(f'<td class="{css}">Localized text</td>')
            self.assertIs(parser.status,expected)
        site='https://moellim.riphah.edu.pk'
        self.assertIsNone(assignment_path('https://evil.example/mod/assign/view.php?id=1',site))
        self.assertEqual(assignment_path(site+'/mod/assign/view.php?id=7&sesskey=secret',site),'/mod/assign/view.php?id=7')
        item=dict(source_key='web-event:7',kind='assignment',title='Report',course='SE',description='',url=site+'/mod/assign/view.php?id=7',due_at=utc_now())
        client=Mock()
        client.request.return_value.text='<td class="submissionstatussubmitted">Submitted</td>'
        rows=reconcile_web(client,[],[item],site,utc_now())
        self.assertTrue(rows[0]['submission_state'])
        client.request.return_value.text='<input name="password">'
        self.assertEqual(reconcile_web(client,[],[dict(item)],site,utc_now()),[])

    def test_worker_confirms_submission_and_preserves_unknown_status(self):
        from cryptography.fernet import Fernet
        from app.moellim.models import MoodleConnection
        from app.moellim.web import WebClient, PREFIX
        from app.moellim.worker import synchronize_due
        import json
        self.app.config['MOODLE_TOKEN_KEY']=Fernet.generate_key().decode()
        secret=PREFIX+json.dumps(dict(sesskey='key',username='student',cookies=[
            dict(name='MoodleSession',value='cookie',domain='moellim.riphah.edu.pk',path='/')]))
        db.session.add(MoodleConnection(user_id=1,remote_user_id=7,display_name='Student',
            token_ciphertext=Fernet(self.app.config['MOODLE_TOKEN_KEY']).encrypt(secret.encode()).decode()))
        db.session.commit()
        item=dict(source_key='web-event:7',kind='assignment',title='Report',course='SE',description='',
            url='https://moellim.riphah.edu.pk/mod/assign/view.php?id=7',due_at=datetime(2028,12,5,10))
        def sync(rows,html):
            db.session.get(MoodleConnection,1).next_sync_at=utc_now();db.session.commit()
            with patch.object(WebClient,'activities',return_value=rows),patch.object(WebClient,'request',return_value=Mock(text=html)):
                synchronize_due()
            self.assertIsNone(db.session.get(MoodleConnection,1).error)
        sync([dict(item)],'<td class="submissionstatusdraft">Draft</td>')
        self.assertIsNone(db.session.scalar(select(MoodleActivity)).completed_at)
        sync([],'<td class="submissionstatussubmitted">Submitted</td>')
        row=db.session.scalar(select(MoodleActivity))
        self.assertIsNotNone(row.completed_at)
        self.assertIsNotNone(row.submitted_at)
        sync([],'<input name="password">')
        self.assertIsNotNone(db.session.scalar(select(MoodleActivity)).submitted_at)

    def test_deleting_account_revokes_personal_subscription(self):
        from app.account.deletion import delete_account
        from app.models import User
        from urllib.parse import urlsplit
        response=self.write('/api/calendar/personal/subscription')
        path=urlsplit(response.json['url']).path
        delete_account(db.session.get(User,1))
        self.assertEqual(self.client.get(path).status_code,404)

    def test_reopening_one_shared_copy_clears_other_personal_copies(self):
        a=self.add_deadline('A')
        other=self.write('/api/room',{'roomName':'Other'}).json
        room=db.session.scalar(select(Room).where(Room.token==other['token']))
        b=RoomDeadline(room_id=room.id,creator_id=1,title='B',description='',due_at=a.due_at)
        db.session.add(b);db.session.flush()
        for row in (a,b):
            db.session.add(UniversityRoomDeadline(room_id=row.room_id,source_key='identity',deadline_id=row.id))
            db.session.add(DeadlineCompletion(deadline_id=row.id,user_id=1))
        db.session.add(MoodleActivity(user_id=1,source_key='assign:7',origin_key='identity',kind='assignment',
            title='Report',course='SE',description='',url='https://example.com',due_at=a.due_at,completed_at=utc_now()))
        db.session.commit()
        self.assertEqual(self.write(f'/api/rooms/{self.room_id}/deadlines/{a.id}/completion',{'completed':False},'PUT').status_code,200)
        self.assertEqual(db.session.scalars(select(DeadlineCompletion)).all(),[])
