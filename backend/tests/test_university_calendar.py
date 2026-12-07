"""Calendar import, campus restrictions, secret handling and sync regressions."""
import json
import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import patch, Mock
from flask import Flask
from flask_migrate import downgrade, upgrade
from sqlalchemy import select, event
import test_moellim as fixtures
from app.extensions import db
from app.models.messaging import utc_now
from app.moellim.models import MoodleConnection, MoodleActivity
from app.moellim.calendar import CalendarClient, feed_url, parse_calendar, PREFIX
from app.moellim.directory import universities, university
from app.moellim.network import Response, public_address
from app.moellim.client import Client, MoodleError, MoodleAPIUnavailable, token_from_credentials
from app.moellim.worker import synchronize_due

NOW = datetime(2026, 12, 7, 12, tzinfo=timezone.utc)
FEED = 'https://canvas.stanford.edu/feeds/calendars/user_123456789_private.ics'


def calendar(events):
    return ('BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Compose tests//EN\r\n' + events + '\r\nEND:VCALENDAR\r\n').encode()


def item(uid='assignment', date='20261208T140000Z', extra=''):
    return f'BEGIN:VEVENT\r\nUID:{uid}\r\nDTSTART:{date}\r\nSUMMARY:Report [CS101]\r\n{extra}\r\nEND:VEVENT'


class CalendarParserTest(unittest.TestCase):
    def test_directory_is_unique_reviewed_and_explicit_about_unverified_access(self):
        rows = universities()
        self.assertEqual(len({row['id'] for row in rows}), len(rows))
        self.assertGreaterEqual(len(rows), 60)
        for row in rows:
            self.assertTrue(row['sources'])
            self.assertTrue(all(url.startswith('https://') for url in row['sources']))
        self.assertEqual(university('hku')['platform'], 'moodle')
        self.assertEqual(university('comsats')['methods'], [])
        self.assertNotIn('credentials', university('ucl')['methods'])

    def test_canvas_and_private_moodle_sakai_urls(self):
        self.assertEqual(feed_url(FEED, university('stanford')), FEED)
        self.assertTrue(feed_url(FEED.replace('https://', 'webcal://'), university('stanford')).startswith('https://'))
        self.assertTrue(feed_url('https://example.instructure.com/feeds/calendars/user_abcdefgh.ics', university('other-canvas')))
        self.assertTrue(feed_url('https://moodle.warwick.ac.uk/calendar/export_execute.php?userid=4&authtoken=secret', university('warwick')))
        self.assertTrue(feed_url('https://lms.lums.edu.pk/access/calendar/private_user/schedule.ics', university('lums')))

    def test_rejects_arbitrary_hosts_paths_ports_credentials_and_local_addresses(self):
        values = ['http://canvas.stanford.edu/feeds/calendars/user_abcdefgh.ics',
            'https://127.0.0.1/feeds/calendars/user_abcdefgh.ics',
            'https://canvas.stanford.edu.evil.example/feeds/calendars/user_abcdefgh.ics',
            'https://canvas.stanford.edu:8443/feeds/calendars/user_abcdefgh.ics',
            'https://user:pass@canvas.stanford.edu/feeds/calendars/user_abcdefgh.ics',
            'https://canvas.stanford.edu/api/v1/users/self',
            'https://canvas.stanford.edu/feeds/calendars/user_abcdefgh.ics#secret',
            'https://canvas.stanford.edu/feeds/calendars/user_%2e%2eabcdefgh.ics']
        for value in values:
            with self.subTest(value=value), self.assertRaises(MoodleError):
                feed_url(value, university('stanford'))
        with patch('app.moellim.network.socket.getaddrinfo', return_value=[
                (10, 1, 6, '', ('2001:4860:4860::8888', 443, 0, 0)),
                (2, 1, 6, '', ('93.184.216.34', 443))]):
            self.assertEqual(public_address('canvas.stanford.edu'), '93.184.216.34')
        for address in ['127.0.0.1', '10.1.2.3', '169.254.169.254', '::1', 'fc00::1']:
            with patch('app.moellim.network.socket.getaddrinfo', return_value=[(2, 1, 6, '', (address, 443))]):
                with self.assertRaises(MoodleError):
                    public_address('canvas.stanford.edu')

    def test_dates_course_groups_html_and_stable_identity(self):
        rows = parse_calendar(calendar(item(extra='DESCRIPTION:<b>Read</b>\r\nURL:javascript:alert(1)')), university('stanford'), now=NOW)
        self.assertEqual(rows[0]['kind'], 'course')
        event_row = rows[1]
        self.assertEqual(event_row['course'], 'CS101')
        self.assertEqual(event_row['title'], 'Report')
        self.assertEqual(event_row['description'], 'Read')
        self.assertEqual(event_row['url'], 'https://canvas.stanford.edu')
        changed = parse_calendar(calendar(item(date='20261209T140000Z')), university('stanford'), now=NOW)
        self.assertEqual(changed[1]['source_key'], event_row['source_key'])
        self.assertNotIn('submission_state', event_row)

    def test_all_day_floating_and_named_timezone(self):
        payload = item().replace('DTSTART:20261208T140000Z', 'DTSTART;VALUE=DATE:20261208')
        row = parse_calendar(calendar(payload), university('stanford'), 'Asia/Karachi', now=NOW)[1]
        self.assertEqual(row['due_date'].isoformat(), '2026-12-08')
        self.assertEqual(row['due_at'], datetime(2026, 12, 8, 18, 59, 59))
        payload = item(date='20261208T140000')
        self.assertEqual(parse_calendar(calendar(payload), university('stanford'), 'Asia/Karachi', now=NOW)[1]['due_at'].hour, 9)
        payload = item().replace('DTSTART:20261208T140000Z', 'DTSTART;TZID=America/New_York:20261208T090000')
        self.assertEqual(parse_calendar(calendar(payload), university('stanford'), now=NOW)[1]['due_at'].hour, 14)

    def test_folded_lines_cancellations_and_recurring_exceptions(self):
        payload = item(extra='RRULE:FREQ=WEEKLY;COUNT=3\r\nEXDATE:20261215T140000Z')
        rows = parse_calendar(calendar(payload), university('stanford'), now=NOW)
        deadlines = [row for row in rows if row['kind'] == 'deadline']
        self.assertEqual(len(deadlines), 2)
        self.assertEqual(len({row['source_key'] for row in deadlines}), 2)
        self.assertEqual(parse_calendar(calendar(item(extra='STATUS:CANCELLED')), university('stanford'), now=NOW), [])
        folded = item().replace('SUMMARY:Report [CS101]', 'SUMMARY:A long\r\n  title [CS101]')
        self.assertIn('A long title', parse_calendar(calendar(folded), university('stanford'), now=NOW)[1]['title'])

    def test_invalid_and_pathological_calendars_are_bounded(self):
        for body in [b'<html>Sign in</html>', calendar(item(extra='RRULE:FREQ=SECONDLY')), calendar(item(extra='RRULE:FREQ=DAILY;INTERVAL=0')), calendar(item(extra='RRULE:FREQ=DAILY;BYSECOND=1,2,3'))]:
            with self.assertRaises(MoodleError):
                parse_calendar(body, university('stanford'), now=NOW)

    def test_transport_rejects_redirects_and_never_re_resolves_connection_host(self):
        from app.moellim.network import request
        with patch('app.moellim.network.public_address', return_value='93.184.216.34'), \
             patch('app.moellim.network.urllib3.HTTPSConnectionPool') as pool:
            response = Mock(status=302, headers={'Location': 'http://127.0.0.1/'})
            pool.return_value.urlopen.return_value = response
            with self.assertRaises(MoodleError):
                request(FEED)
            self.assertFalse(pool.return_value.urlopen.call_args.kwargs['redirect'])
            self.assertFalse(pool.return_value.urlopen.call_args.kwargs['retries'])
            connection = pool.return_value.ConnectionCls('canvas.stanford.edu', port=443)
            with patch('app.moellim.network.create_connection') as connect:
                connection._new_conn()
            self.assertEqual(connect.call_args.args[0], ('93.184.216.34', 443))
            self.assertEqual(pool.call_args.kwargs['assert_hostname'], 'canvas.stanford.edu')

    def test_partial_moodle_services_and_explicit_submission_status(self):
        info = {'functions': [{'name': name} for name in ['core_enrol_get_users_courses', 'mod_assign_get_assignments', 'mod_assign_get_submission_status']]}
        def answer(function, **params):
            return {'core_webservice_get_site_info': info,
                'core_enrol_get_users_courses': [{'id': 1, 'fullname': 'CS'}],
                'mod_assign_get_assignments': {'courses': [{'id': 1, 'assignments': [{'id': 2, 'cmid': 3, 'name': 'Report'}]}]},
                'mod_assign_get_submission_status': {'lastattempt': {'submission': {'status': 'submitted'}}}}[function]
        client = Client('secret', 'https://moodle.warwick.ac.uk')
        with patch.object(client, 'call', side_effect=answer):
            rows = client.activities(4)
        self.assertTrue(rows[1]['submission_state'])
        self.assertTrue(client.capabilities['submissionSync'])
        info['functions'].pop()
        with patch.object(client, 'call', side_effect=answer):
            rows = client.activities(4)
        self.assertNotIn('submission_state', rows[1])
        self.assertFalse(client.capabilities['submissionSync'])

    def test_browser_sso_and_disabled_services_do_not_receive_passwords(self):
        for settings in [{'enablemobilewebservice': 1, 'typeoflogin': value} for value in (2, 3, '2', '3')] + [{'enablemobilewebservice': 0}, {}]:
            with patch('app.moellim.client.post', return_value=[{'data': settings}]) as post:
                with self.assertRaises(MoodleAPIUnavailable):
                    # Generic-campus auth works without requiring Flask server config.
                    with Flask(__name__).app_context():
                        token_from_credentials('student', 'private', site='https://moodle.warwick.ac.uk')
                self.assertEqual(post.call_count, 1)
                self.assertNotIn('private', str(post.call_args))

    def test_app_login_type_one_can_request_token_after_public_preflight(self):
        for value in (1, '1'):
            with patch('app.moellim.client.post', side_effect=[
                [{'data': {'enablemobilewebservice': 1, 'typeoflogin': value}}],
                {'token': 'issued-token'},
            ]) as post, Flask(__name__).app_context():
                self.assertEqual(token_from_credentials('student', 'private', site='https://www.vle.cam.ac.uk'), 'issued-token')
                self.assertEqual(post.call_count, 2)
                self.assertNotIn('private', str(post.call_args_list[0]))

    def test_failed_or_invalid_preflight_never_sends_generic_campus_password(self):
        for config in (None, [], {'error': 'unavailable'}, [{'error': True}], [{'data': None}]):
            with patch('app.moellim.client.post', return_value=config) as post, Flask(__name__).app_context():
                with self.assertRaises(MoodleAPIUnavailable):
                    token_from_credentials('student', 'private', site='https://www.vle.cam.ac.uk')
                self.assertEqual(post.call_count, 1)
                self.assertNotIn('private', str(post.call_args))
        with patch('app.moellim.client.post', side_effect=MoodleError('Unavailable')) as post, Flask(__name__).app_context():
            with self.assertRaises(MoodleAPIUnavailable):
                token_from_credentials('student', 'private', site='https://www.vle.cam.ac.uk')
            self.assertEqual(post.call_count, 1)


    def test_slow_submission_checks_do_not_discard_fetched_deadlines(self):
        clock = [0]
        calls = []
        functions = ['core_enrol_get_users_courses', 'mod_assign_get_assignments',
                     'mod_assign_get_submission_status', 'core_calendar_get_calendar_events']
        def answer(function, **params):
            calls.append(function)
            if function == 'mod_assign_get_submission_status':
                clock[0] = 80
                return {'lastattempt': {'submission': {'status': 'submitted'}}}
            return {
                'core_webservice_get_site_info': {'functions': [{'name': name} for name in functions]},
                'core_enrol_get_users_courses': [{'id': 1, 'fullname': 'CS'}],
                'mod_assign_get_assignments': {'courses': [{'id': 1, 'assignments': [
                    {'id': number, 'cmid': number, 'name': 'Report'} for number in (1, 2)]}]},
                'core_calendar_get_calendar_events': {'events': [{'id': 3, 'name': 'Exam', 'courseid': 1, 'timestart': 1800000000}]},
            }[function]
        client = Client('secret', 'https://moodle.warwick.ac.uk')
        with patch.object(client, 'call', side_effect=answer), patch('app.moellim.client.time.monotonic', side_effect=lambda: clock[0]):
            rows = client.activities(1)
        self.assertTrue(any(row['title'] == 'Exam' for row in rows))
        self.assertEqual(calls.count('mod_assign_get_submission_status'), 1)
        self.assertLess(calls.index('core_calendar_get_calendar_events'), calls.index('mod_assign_get_submission_status'))

    def test_feed_download_size_is_bounded_without_exposing_private_url(self):
        from app.moellim.network import request
        with patch('app.moellim.network.public_address', return_value='93.184.216.34'), \
             patch('app.moellim.network.urllib3.HTTPSConnectionPool') as pool:
            pool.return_value.urlopen.return_value = Mock(status=200, headers={'Content-Length': '3000000'})
            with self.assertRaises(MoodleError) as raised:
                request(FEED)
            self.assertNotIn(FEED, str(raised.exception))
            pool.return_value.urlopen.return_value.read.assert_not_called()


class CalendarConnectionTest(fixtures.MoellimTest):
    def setUp(self):
        super().setUp()
        self.app.config['PERFORMANCE_LIMITS_ENABLED'] = False
        tomorrow = (datetime.now(timezone.utc) + timedelta(days=1)).strftime('%Y%m%dT140000Z')
        self.feed_body = calendar(item(date=tomorrow))
        self.connection_body = {'institutionId': 'stanford', 'method': 'calendar', 'calendarUrl': FEED, 'timezone': 'Asia/Karachi'}

    def connect_calendar(self):
        with patch('app.moellim.calendar.request', return_value=Response(200, {'ETag': '"v1"'}, self.feed_body)):
            return self.write('/api/moellim/connection', self.connection_body)

    def make_due(self):
        row = db.session.get(MoodleConnection, 1)
        row.next_sync_at = utc_now() - timedelta(minutes=1)
        db.session.commit()

    def test_calendar_connection_encryption_privacy_and_manual_completion(self):
        response = self.connect_calendar()
        self.assertEqual(response.status_code, 201, response.json)
        self.assertEqual(response.json['authMethod'], 'calendar')
        self.assertFalse(response.json['capabilities']['submissionSync'])
        self.assertNotIn(FEED, json.dumps(response.json))
        connection = db.session.get(MoodleConnection, 1)
        self.assertNotIn(FEED, connection.token_ciphertext)
        deadline = db.session.scalar(select(MoodleActivity).where(MoodleActivity.kind == 'deadline'))
        self.assertEqual(self.write(f'/api/moellim/activities/{deadline.id}/completion', {'completed': True}, 'PUT').status_code, 200)
        self.sign_in(2)
        self.assertEqual(self.client.get('/api/moellim').json['activities'], [])
        self.assertEqual(self.write(f'/api/moellim/activities/{deadline.id}/completion', {'completed': True}, 'PUT').status_code, 404)

    def test_conditional_get_does_not_rewrite_activities(self):
        self.connect_calendar(); self.make_due()
        statements = []
        def record(_conn, _cursor, statement, _parameters, _context, _many):
            if 'moodle_activities' in statement and statement.lstrip().upper().startswith(('UPDATE', 'INSERT', 'DELETE')):
                statements.append(statement)
        event.listen(db.engine, 'before_cursor_execute', record)
        try:
            with patch('app.moellim.calendar.request', return_value=Response(304, {}, b'')) as request:
                synchronize_due(user_id=1)
            self.assertEqual(request.call_args.kwargs['headers']['If-None-Match'], '"v1"')
            self.assertEqual(statements, [])
            self.assertIsNone(db.session.get(MoodleConnection, 1).error)
        finally:
            event.remove(db.engine, 'before_cursor_execute', record)

    def test_cancellation_removes_personal_event_without_marking_it_done(self):
        self.connect_calendar(); self.make_due()
        with patch('app.moellim.calendar.request', return_value=Response(200, {}, calendar(''))):
            synchronize_due(user_id=1)
        self.assertEqual(list(db.session.scalars(select(MoodleActivity))), [])

    def test_failed_feed_retains_deadlines_and_backs_off(self):
        self.connect_calendar(); self.make_due()
        with patch('app.moellim.calendar.request', side_effect=MoodleError('Private calendar link expired.')):
            synchronize_due(user_id=1)
        self.assertIsNotNone(db.session.scalar(select(MoodleActivity).where(MoodleActivity.kind == 'deadline')))
        connection = db.session.get(MoodleConnection, 1)
        self.assertEqual(connection.sync_failures, 1)
        self.assertGreater(connection.next_sync_at, utc_now() + timedelta(minutes=9))
        self.assertNotIn(FEED, json.dumps(self.client.get('/api/moellim').json))

    def test_directory_is_cacheable_and_private_api_requires_login(self):
        response = self.client.get('/api/moellim/directory')
        self.assertEqual(len(response.json['universities']), len(universities()))
        self.assertEqual(response.headers['Cache-Control'], 'private, max-age=3600')
        self.assertEqual(self.client.get('/api/moellim/directory', headers={'If-None-Match': response.headers['ETag']}).status_code, 304)
        self.sign_in(None)
        self.assertEqual(self.client.get('/api/moellim/directory').status_code, 401)

    def test_calendar_method_cannot_be_used_for_unverified_portal(self):
        response = self.write('/api/moellim/connection', {**self.connection_body, 'institutionId': 'comsats'})
        self.assertEqual(response.status_code, 400)

    def test_migration_roundtrip_preserves_legacy_tokens(self):
        self.connect_moodle()
        secret = db.session.get(MoodleConnection, 1).token_ciphertext
        db.session.remove()
        downgrade(directory=self.migrations, revision='3c71e9b04a62')
        upgrade(directory=self.migrations)
        connection = db.session.get(MoodleConnection, 1)
        self.assertEqual(connection.token_ciphertext, secret)
        self.assertEqual(connection.sync_failures, 0)

    def test_initial_import_batches_lookups_and_assigns_sharing_identity(self):
        tomorrow = (datetime.now(timezone.utc) + timedelta(days=1)).strftime('%Y%m%dT140000Z')
        self.feed_body = calendar('\r\n'.join(item(uid=str(index), date=tomorrow) for index in range(200)))
        statements = []
        def record(_conn, _cursor, statement, _parameters, _context, _many):
            if 'moodle_activities' in statement and statement.lstrip().upper().startswith('SELECT'):
                statements.append(statement)
        event.listen(db.engine, 'before_cursor_execute', record)
        try:
            result = self.connect_calendar()
        finally:
            event.remove(db.engine, 'before_cursor_execute', record)
        self.assertEqual(result.status_code, 201, result.json)
        self.assertLessEqual(len(statements), 2)
        rows = list(db.session.scalars(select(MoodleActivity)))
        self.assertEqual(len(rows), 201)
        self.assertTrue(all(row.origin_key for row in rows))

    def test_generic_canvas_uses_the_actual_tenant_for_source_isolation(self):
        self.connection_body = {**self.connection_body, 'institutionId': 'other-canvas',
            'calendarUrl': 'https://campus-one.instructure.com/feeds/calendars/user_abcdefgh.ics'}
        response = self.connect_calendar()
        self.assertEqual(response.status_code, 201, response.json)
        self.assertEqual(response.json['siteUrl'], 'https://campus-one.instructure.com')

    def test_replaced_connection_retains_its_newer_sync_lease(self):
        from app.moellim.client import cipher
        self.connect_moodle()
        lease = utc_now() + timedelta(minutes=12)
        def reconnect(_remote_user):
            connection = db.session.get(MoodleConnection, 1)
            connection.token_ciphertext = cipher().encrypt(b'new-token').decode()
            connection.lease_until = lease
            db.session.commit()
            return [self.item]
        with patch('app.moellim.worker.Client.activities', side_effect=reconnect):
            synchronize_due(user_id=1)
        self.assertEqual(db.session.get(MoodleConnection, 1).lease_until, lease)
        self.assertEqual(list(db.session.scalars(select(MoodleActivity))), [])

    def test_admin_configured_campuses_remain_available_in_directory(self):
        self.app.config['UNIVERSITY_SITES'] = json.dumps([{'provider': 'moodle', 'name': 'Local campus', 'url': 'https://moodle.example.edu'}])
        rows = self.client.get('/api/moellim/directory').json['universities']
        entry = next(item for item in rows if item['name'] == 'Local campus')
        self.assertTrue(entry['id'].startswith('configured-'))
        self.assertEqual(university(entry['id'])['siteUrl'], 'https://moodle.example.edu')
        self.assertIn('credentials', entry['methods'])

    def test_removed_configured_campus_can_still_be_disconnected(self):
        self.app.config['UNIVERSITY_SITES'] = json.dumps([{'provider': 'moodle', 'name': 'Local campus', 'url': 'https://moodle.example.edu'}])
        entry = next(item for item in self.client.get('/api/moellim/directory').json['universities'] if item['name'] == 'Local campus')
        with patch('app.moellim.Client.call', return_value=self.info):
            result = self.write('/api/moellim/connection', {'institutionId': entry['id'], 'method': 'token', 'token': self.token_value})
        self.assertEqual(result.status_code, 201, result.json)
        self.app.config['UNIVERSITY_SITES'] = '[]'
        self.assertEqual(self.client.get('/api/moellim').status_code, 200)
        self.assertEqual(self.write('/api/moellim/connection', {}, 'DELETE').status_code, 200)

