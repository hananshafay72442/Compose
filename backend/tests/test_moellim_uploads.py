import json
import unittest
from unittest.mock import Mock, patch

from cryptography.fernet import Fernet
from flask_migrate import downgrade, upgrade
from sqlalchemy import func, select

import test_messaging as fixtures
from app.extensions import db
from app.models import Announcements, PushSubscription, RoomAlert, RoomAlertSetting, RoomDeadline, RoomPushDelivery, UserSettings
from app.models.messaging import utc_now
from app.moellim.client import Client, MoodleError
from app.moellim.models import MoodleActivity, MoodleConnection, MoodlePush, UniversityRoomLink
from app.moellim.uploads import UploadScan, STATE_METHOD
from app.moellim.web import PREFIX, WebClient
from app.moellim.worker import synchronize_due


def course(cid):
    return dict(source_key=f'course:{cid}', kind='course', title=f'Course {cid}', course=f'C{cid}',
                description='', due_at=None, url=f'https://moellim.riphah.edu.pk/course/view.php?id={cid}')


def material(mid, name='Lecture', **kwargs):
    return {'id': mid, 'module': 'resource', 'name': name, 'visible': True, 'uservisible': True,
            'url': 'https://other.invalid/?sesskey=secret', 'content': 'private', **kwargs}


def state(cid, *modules):
    return {'error': False, 'data': json.dumps({'course': {'id': cid}, 'cm': modules})}


class UploadTest(unittest.TestCase):
    setUp = fixtures.MessagingTest.setUp
    tearDown = fixtures.MessagingTest.tearDown
    sign_in = fixtures.MessagingTest.sign_in
    headers = fixtures.MessagingTest.headers
    write = fixtures.MessagingTest.write
    settings = fixtures.MessagingTest.settings

    def connect(self, web=True, existing=()):
        key = Fernet.generate_key()
        self.app.config['MOODLE_TOKEN_KEY'] = key.decode()
        secret = PREFIX + json.dumps({'username': 'student', 'sesskey': 'secret', 'cookies': [
            {'name': 'MoodleSession', 'value': 'cookie', 'domain': 'moellim.riphah.edu.pk', 'path': '/'}
        ]}) if web else 'test-moodle-token'
        db.session.add(MoodleConnection(user_id=1, remote_user_id=42, display_name='Student',
                       last_sync_at=utc_now(), token_ciphertext=Fernet(key).encrypt(secret.encode()).decode()))
        db.session.add_all(MoodleActivity(user_id=1, **course(cid)) for cid in existing)
        db.session.commit()

    def run_sync(self):
        row = db.session.get(MoodleConnection, 1)
        row.next_sync_at = utc_now()
        db.session.commit()
        synchronize_due()
        self.assertIsNone(row.error)

    def web_sync(self, replies, pending=None):
        with patch.object(WebClient, 'courses', return_value=[course(i + 1) for i in range(len(replies))]), \
                patch.object(WebClient, 'pending_work', return_value=pending or []), \
                patch.object(WebClient, 'request', return_value=Mock(json=lambda: replies)) as request:
            self.run_sync()
            self.assertEqual(request.call_count, 1)
            self.assertEqual(request.call_args.args, ('POST', '/lib/ajax/service.php'))
            self.assertEqual(request.call_args.kwargs['json'][0],
                             {'index': 0, 'methodname': STATE_METHOD, 'args': {'courseid': 1}})

    def link(self, name='*'):
        self.assertEqual(self.write('/api/moellim/sharing', {'roomId': self.room_id, 'course': name}).status_code, 201)
        link = self.client.get('/api/moellim/sharing').json['links'][0]
        self.assertFalse(link['announceUploads'])
        return '/api/moellim/sharing/' + str(link['id'])

    def count(self, model):
        return db.session.scalar(select(func.count()).select_from(model))

    def test_heading_only_scoped_announcement_and_push_once(self):
        self.connect(existing=[1, 2])
        for uid in [1, 2]:
            db.session.add(UserSettings(user_id=uid, push_enabled=True))
            db.session.add(PushSubscription(user_id=uid, endpoint_hash=str(uid),
                endpoint='https://fcm.googleapis.com/fcm/send/test', p256dh='test', auth='test'))
        db.session.add(RoomAlertSetting(room_id=self.room_id, user_id=4))
        db.session.commit()
        # An upgraded account has a previous timeline sync, but no per-course baseline.
        self.web_sync([state(1, material(10)), state(2)])
        self.assertEqual(self.client.get('/api/moellim').json['uploadSync'], {'selected': 2, 'checked': 2})
        self.assertEqual(self.client.get('/api/moellim/notifications').json['unread'], 0)
        self.assertEqual(self.client.get('/api/moellim/sharing').json['courses'], ['Course 1', 'Course 2'])
        link = self.link('Course 1')
        self.assertEqual(self.write(link, {'announceUploads': True}, 'PATCH').status_code, 200)
        self.assertEqual(self.count(Announcements), 0)
        self.assertEqual(self.count(MoodlePush), 0)
        assessment = material(11, '<b>Assessment &amp; quiz</b>')
        changed = [state(1, material(10, 'Renamed'), assessment, assessment, material(12, 'Lecture', module='url'), material(13, visible=False),
                         material(14, uservisible=False), material(15, stealth=True),
                         material(16, module='forum'), material(17, module='quiz'), material(18, module='assign')),
                   state(2, material(30, 'Other course'))]
        self.web_sync(changed)
        self.web_sync(changed)
        self.assertEqual(self.count(MoodlePush), 3)
        self.assertEqual(self.count(RoomPushDelivery), 2)
        self.assertEqual(self.count(RoomAlert), 2)
        self.assertEqual(self.count(RoomDeadline), 0)
        self.assertEqual(self.count(Announcements), 2)
        self.assertEqual(self.client.get('/api/moellim/notifications').json['unread'], 3)
        activity = db.session.scalar(select(MoodleActivity).where(MoodleActivity.source_key == 'module:11'))
        self.assertEqual(activity.description, '')
        self.assertEqual(activity.url, 'https://moellim.riphah.edu.pk/mod/resource/view.php?id=11')
        self.sign_in(2)
        url = f'/api/rooms/{self.room_id}/announcements'
        posts = self.client.get(url).json['announcements']
        self.assertEqual({p['title'] for p in posts}, {'Assessment & quiz', 'Lecture'})
        self.assertEqual({p['announcement'] for p in posts}, {'New upload on Moellim — Course 1'})
        self.assertNotIn('secret', json.dumps(posts))
        alerts = self.client.get('/api/notifications/room-activity').json['notifications']
        self.assertEqual(len(alerts), 2)
        self.assertTrue(all('view=announcements&announcement=' in a['url'] for a in alerts))
        self.assertEqual(self.write(link, {'announceUploads': False}, 'PATCH').status_code, 404)
        self.sign_in(3)
        self.assertEqual(self.client.get(url).status_code, 404)

    def test_denied_or_malformed_scan_does_not_disrupt_deadlines_or_backfill(self):
        self.connect()
        link = self.link()
        self.assertEqual(self.write(link, {'announceUploads': 'false'}, 'PATCH').status_code, 400)
        self.assertEqual(self.write(link, {'announceUploads': True}, 'PATCH').status_code, 200)
        pending = dict(course(1), source_key='web-event:2', kind='quiz', title='Quiz', due_at=utc_now())
        self.web_sync([{'error': True, 'exception': {'errorcode': 'accessexception'}}], [pending])
        self.web_sync([state(2, material(10))], [pending])
        self.web_sync([state(1, material(10), material('invalid'))], [pending])
        self.web_sync([state(1, material(10))], [pending])
        self.assertEqual(self.count(Announcements), 0)
        self.assertEqual(self.count(RoomDeadline), 1)
        self.web_sync([state(1, material(10), material(11))], [pending])
        self.assertEqual(self.count(Announcements), 1)
        self.assertEqual(self.write(link, {'announceUploads': False}, 'PATCH').status_code, 200)
        self.web_sync([state(1, material(12))], [pending])
        self.assertEqual(self.count(Announcements), 1)
        self.assertEqual(self.write(link, {'announceUploads': True}, 'PATCH').status_code, 200)
        self.web_sync([state(1, material(12))], [pending])
        self.assertEqual(self.count(Announcements), 1)
        self.assertEqual(self.write(link, {}, 'DELETE').status_code, 200)
        self.web_sync([state(1, material(13))], [pending])
        self.assertEqual(self.count(Announcements), 1)

    def test_web_page_fallback_uses_only_same_site_activity_titles(self):
        scan = UploadScan({})
        client = Mock()
        unavailable = Mock(json=lambda: [{'error': True, 'exception': {'errorcode': 'servicenotavailable'}}])
        page = Mock(headers={'Content-Type': 'text/html'}, text="""
           <body id="page-course-view-weeks" class="course-1">
           <a class="courseindex-link" href="/mod/resource/view.php?id=41">Duplicate</a>
           <li class="activity resource modtype_resource" id="module-41">
             <a href="/mod/resource/view.php?id=41&amp;sesskey=secret" class="aalink stretched-link">
             <span class="instancename">Lecture 4 <span class="accesshide"> File</span></span></a></li>
           <li class="activity" id="module-42"><a class="aalink" href="https://other.invalid/mod/resource/view.php?id=42">
             <span class="instancename">External</span></a></li>
           <li class="activity" id="module-43"><a class="aalink" href="/mod/forum/view.php?id=43">
             <span class="instancename">Announcements</span></a></li></body>""")
        client.request.side_effect = [unavailable, page]
        result = scan.web_rows(client, [course(1)])
        self.assertEqual([r['title'] for r in result], ['Lecture 4'])
        self.assertEqual(result[0]['url'], 'https://moellim.riphah.edu.pk/mod/resource/view.php?id=41')
        self.assertEqual(client.request.call_args.args, ('GET', '/course/view.php?id=1'))
        self.assertEqual(client.request.call_count, 2)

    def test_rotation_and_failed_batches(self):
        scan = UploadScan({})
        courses = [course(i) for i in range(1, 14)]
        client = Mock()
        client.request.side_effect = MoodleError('Unavailable')
        self.assertEqual(scan.web_rows(client, courses), [])
        self.assertEqual(client.request.call_count, 2)
        self.assertEqual(scan.state(), {'cursor': 10, 'courses': [], 'checked': 0, 'selected': 10})
        self.assertEqual(UploadScan(scan.state()).select_courses(range(1, 14))[:3], [11, 12, 13])

    def test_denied_course_does_not_starve_the_rest_of_a_batch(self):
        scan = UploadScan({})
        client = Mock()
        client.request.side_effect = [
            Mock(json=lambda: [{'error': True, 'exception': {'errorcode': 'accessexception'}}]),
            Mock(json=lambda: [state(2, material(22)), state(3)])]
        rows = scan.web_rows(client, [course(1), course(2), course(3)])
        self.assertEqual([r['source_key'] for r in rows], ['module:22'])
        self.assertEqual(scan.state()['courses'], [2, 3])
        self.assertEqual([r['args']['courseid'] for r in client.request.call_args.kwargs['json']], [2, 3])

    def test_token_api_uses_existing_content_request_and_room_permission(self):
        self.connect(web=False, existing=[4])
        functions = ['core_enrol_get_users_courses', 'core_course_get_contents']
        contents = [{'modules': []}]
        responses = {'core_webservice_get_site_info': {'functions': [{'name': name} for name in functions]},
                     'core_enrol_get_users_courses': [{'id': 4, 'fullname': 'Course 4'}],
                     'core_course_get_contents': contents}
        with patch.object(Client, 'call', side_effect=lambda name, **kwargs: responses[name]):
            self.run_sync()
            link = self.link()
            contents[0]['modules'].append(dict(id=1, modname='resource', name='Old'))
            self.run_sync()
            self.assertEqual(self.count(Announcements), 0)
            self.assertEqual(self.write(link, {'announceUploads': True}, 'PATCH').status_code, 200)
            self.write('/api/moellim/connection', {'notify': False}, 'PATCH')
            contents[0]['modules'].extend([dict(id=2, modname='resource', name='Notes'),
                                          dict(id=3, modname='resource', name='Notes'),
                                          dict(id=4, modname='forum', name='Forum')])
            self.run_sync()
            self.assertEqual(self.count(Announcements), 2)
            self.assertEqual(self.client.get('/api/moellim/notifications').json['unread'], 1)
            archived = self.write(self.base + '/administration/archive',
                                  {'archived': True, 'reason': 'Finished'}, 'PUT')
            self.assertEqual(archived.status_code, 200)
            contents[0]['modules'].append(dict(id=5, modname='resource', name='New'))
            self.run_sync()
            self.assertEqual(self.count(Announcements), 2)

    def test_deadline_only_links_survive_migration_with_no_automatic_sharing(self):
        self.connect()
        link = self.link()
        self.write(link, {'announceUploads': True}, 'PATCH')
        db.session.remove()
        downgrade(directory=self.migrations, revision='b6d9e40f2a13')
        upgrade(directory=self.migrations)
        self.assertFalse(db.session.scalar(select(UniversityRoomLink)).announce_uploads)
