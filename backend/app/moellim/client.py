"""Server-side Moodle REST client. Credentials never appear in URLs or errors."""
from datetime import datetime, timezone
import time
from html.parser import HTMLParser
from urllib.parse import urlsplit
import requests
from flask import current_app
from cryptography.fernet import Fernet
from ..rooms.permissions import RoomAccessError


class MoodleError(RoomAccessError):
    pass


class MoodleAPIUnavailable(MoodleError):
    pass


def cipher():
    try:
        return Fernet(current_app.config.get('MOODLE_TOKEN_KEY', '').encode())
    except (ValueError, TypeError):
        raise MoodleError('University connection encryption is not configured on the server.', 503) from None


def base_url():
    url = current_app.config.get('MOODLE_URL', 'https://moellim.riphah.edu.pk').rstrip('/')
    parsed = urlsplit(url)
    if parsed.scheme != 'https' or not parsed.hostname or parsed.username or parsed.password or parsed.query or parsed.fragment:
        raise MoodleError('The Moellim server URL must be configured with HTTPS.', 503)
    return url


ERROR_MESSAGES = {
    'invalidlogin': 'Moellim could not sign you in. Check your university username and password.',
    'invalidtoken': 'This Moodle API token is invalid or has expired. Generate a new token and reconnect.',
    'servicenotavailable': 'Moellim has disabled the requested API service. Ask the university LMS administrator to enable it or provide a token for an enabled service.',
    'enablewsdescription': 'Moellim web services are disabled by the university. The LMS administrator must enable API access.',
    'webservicenotenabled': 'Moellim web services are disabled by the university. The LMS administrator must enable API access.',
    'accessexception': 'This Moodle account or token does not have access to the requested API function. Ask the LMS administrator to check the service permissions.',
    'cannotcreatetoken': 'Moellim does not allow this account to create an API token. Ask the LMS administrator for an authorized token.',
    'cannotcreatetokenforuser': 'Moellim does not allow this account to create an API token. Ask the LMS administrator for an authorized token.',
    'passwordisexpired': 'Your Moellim password has expired. Update it on Moellim, then reconnect.',
    'usernotconfirmed': 'Confirm your university Moodle account on Moellim before connecting.',
}


def post(path, data, *, json_body=False, site=None):
    try:
        if site and site != base_url():
            from .network import request
            if json_body:
                response = request(site + path, method='POST', json_data=data)
            else:
                response = request(site + path, method='POST', data=data)
        else:
            response = requests.post((site or base_url()) + path, **({'json': data} if json_body else {'data': data}),
                                     timeout=(5, 25), allow_redirects=False)
        if response.status_code != 200 or len(response.content) > 10_000_000:
            raise ValueError()
        result = response.json()
    except (requests.RequestException, ValueError):
        raise MoodleError('Moellim could not be reached. Check the server address and try again.', 502) from None
    if isinstance(result, dict) and ('exception' in result or 'error' in result):
        code = result.get('errorcode', '')
        message = ERROR_MESSAGES.get(code, 'Moellim could not complete this request. Check the account’s API access with the university LMS administrator.')
        if site and site != base_url():
            message = message.replace('Moellim', 'Your university')
        current_app.logger.info('Moellim request rejected (%s).', code if code in ERROR_MESSAGES else 'unrecognized_error')
        error_type = MoodleAPIUnavailable if code in ('servicenotavailable', 'enablewsdescription', 'webservicenotenabled', 'cannotcreatetoken', 'cannotcreatetokenforuser') else MoodleError
        raise error_type(message, 400)
    return result


def token_from_credentials(username, password, site=None):
    service = current_app.config.get('MOODLE_SERVICE', 'moodle_mobile_app') if site is None else 'moodle_mobile_app'
    if service == 'moodle_mobile_app':
        try:
            config = post('/lib/ajax/service.php?info=tool_mobile_get_public_config',
                          [{'index': 0, 'methodname': 'tool_mobile_get_public_config', 'args': {}}], json_body=True, site=site)
        except MoodleError:
            config = None
        if site and not (isinstance(config, list) and config and isinstance(config[0], dict)
                         and not config[0].get('error') and isinstance(config[0].get('data'), dict)):
            raise MoodleAPIUnavailable('Your university could not confirm direct Moodle sign-in. Use its calendar export instead.')
        if isinstance(config, list) and config and not config[0].get('error'):
            public = config[0].get('data', {})
            # Moodle tool_mobile: 1 = app, 2 = browser, 3 = embedded browser.
            if site and public.get('typeoflogin') in (2, 3, '2', '3'):
                raise MoodleAPIUnavailable('This university requires browser single sign-on. Use its calendar export instead. Compose cannot use your SSO password directly.')
            enabled = public.get('enablemobilewebservice')
            if enabled in (0, False, '0'):
                if site:
                    raise MoodleAPIUnavailable('This university has disabled its Moodle mobile service. Use an available calendar export instead.')
                raise MoodleAPIUnavailable('Moellim has disabled its mobile API service. University credentials cannot issue a token for this service until the Riphah LMS administrator enables it. You can also use an authorized token for another enabled service.')
            if site and (enabled not in (1, True, '1') or public.get('typeoflogin') not in (1, '1')):
                raise MoodleAPIUnavailable('Your university could not confirm direct Moodle sign-in. Use its calendar export instead.')
    result = post('/login/token.php', {'username': username, 'password': password,
                                     'service': service}, site=site)
    token = result.get('token') if isinstance(result, dict) else None
    if not token:
        raise MoodleError('Moellim did not issue a token. Use an API token or contact the Moodle administrator.')
    return token


class PlainText(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts = []
    def handle_data(self, data):
        self.parts.append(data)


def plain(value):
    parser = PlainText()
    parser.feed(str(value or ''))
    return ' '.join(' '.join(parser.parts).split())[:5000]


def timestamp(value):
    return datetime.fromtimestamp(int(value), timezone.utc).replace(tzinfo=None) if value else None


class Client:
    def __init__(self, token, site=None):
        self.token = token
        self.site = site or base_url()
        self.deadline = None
        self.uploads = None
    def call(self, function, **params):
        if self.deadline is not None and time.monotonic() > self.deadline:
            raise MoodleError('The university took too long to synchronize. Previous deadlines are kept until the next successful check.')
        return post('/webservice/rest/server.php', {'wstoken': self.token, 'wsfunction': function,
                    'moodlewsrestformat': 'json', **params}, site=self.site)
    def activities(self, user_id):
        self.deadline = time.monotonic() + 75
        info = self.call('core_webservice_get_site_info')
        self.identity = info
        functions = {entry['name'] for entry in info.get('functions', [])}
        if 'core_enrol_get_users_courses' not in functions:
            raise MoodleError('This Moodle service cannot read your enrolled courses. Use a calendar export instead.')
        self.capabilities = {
            'courseInfo': True,
            'deadlines': bool(functions & {'mod_assign_get_assignments', 'mod_quiz_get_quizzes_by_courses', 'core_calendar_get_calendar_events'}),
            'submissionSync': {'mod_assign_get_assignments', 'mod_assign_get_submission_status'} <= functions,
        }
        courses = self.call('core_enrol_get_users_courses', userid=user_id)
        if not isinstance(courses, list) or len(courses) > 100:
            raise MoodleError('This account exceeds the 100-course synchronization limit.')
        names = {course['id']: plain(course['fullname']) for course in courses}
        params = {f'courseids[{i}]': course['id'] for i, course in enumerate(courses)}
        rows = [{'source_key': f"course:{int(c['id'])}", 'kind': 'course',
                 'title': plain(c['fullname'])[:250], 'course': plain(c.get('shortname'))[:250],
                 'description': plain(c.get('summary')), 'url': self.site + f"/course/view.php?id={int(c['id'])}",
                 'due_at': None} for c in courses]

        def add(key, kind, title, course_id, description, path, due=None):
            rows.append({'source_key': key, 'kind': kind, 'title': plain(title)[:250],
                         'course': names.get(course_id, 'University')[:250], 'description': plain(description),
                         'url': self.site + path, 'due_at': timestamp(due)})

        assignment_rows = []
        if courses and 'mod_assign_get_assignments' in functions:
            for course in self.call('mod_assign_get_assignments', **params).get('courses', []):
                for item in course.get('assignments', []):
                    add(f"assign:{item['id']}", 'assignment', item['name'], course['id'], item.get('intro'),
                        f"/mod/assign/view.php?id={int(item['cmid'])}", item.get('duedate'))
                    assignment_rows.append((int(item['id']), rows[-1]))
        if courses and 'mod_quiz_get_quizzes_by_courses' in functions:
            for item in self.call('mod_quiz_get_quizzes_by_courses', **params).get('quizzes', []):
                add(f"quiz:{item['id']}", 'quiz', item['name'], item['course'], item.get('intro'),
                    f"/mod/quiz/view.php?id={int(item['coursemodule'])}", item.get('timeclose'))
        if 'core_calendar_get_calendar_events' in functions:
            now = int(datetime.now(timezone.utc).timestamp())
            events = self.call('core_calendar_get_calendar_events', **{'options[timestart]': now - 30 * 86400,
                              'options[timeend]': now + 366 * 86400,
                              **{f'events[courseids][{i}]': course['id'] for i, course in enumerate(courses)}}).get('events', [])
            for item in events:
                if item.get('modulename') == 'assign' and 'mod_assign_get_assignments' in functions:
                    continue
                if item.get('modulename') == 'quiz' and 'mod_quiz_get_quizzes_by_courses' in functions:
                    continue
                add(f"event:{item['id']}", 'deadline', item['name'], item.get('courseid'), item.get('description'),
                    f"/calendar/view.php?view=day&time={int(item['timestart'])}", item.get('timestart'))
        if self.capabilities['submissionSync']:
            # Rotate a bounded batch. A missing/denied response is unknown, never done.
            assignment_rows.sort(key=lambda entry: entry[0])
            offset = (int(datetime.now(timezone.utc).timestamp()) // 300 * 40) % max(1, len(assignment_rows))
            checks = (assignment_rows + assignment_rows)[offset:offset + min(40, len(assignment_rows))]
            for assignment_id, row in checks:
                if time.monotonic() > self.deadline - 10:
                    break
                try:
                    attempt = self.call('mod_assign_get_submission_status', assignid=assignment_id, userid=user_id).get('lastattempt', {})
                    submission = attempt.get('teamsubmission') or attempt.get('submission') or {}
                    state = submission.get('status')
                    if state in ('submitted', 'draft', 'new', 'reopened'):
                        row['submission_state'] = state == 'submitted'
                except MoodleError:
                    continue
        if 'core_course_get_contents' in functions:
            from .uploads import MATERIALS
            course_ids = self.uploads.select_courses(names, 20) if self.uploads else list(names)[:20]
            for cid in course_ids:
                if time.monotonic() > self.deadline - 10:
                    break
                if self.uploads:
                    self.uploads.cursor = cid
                try:
                    options = {'options[0][name]': 'excludecontents', 'options[0][value]': 1} if self.uploads else {}
                    sections = self.call('core_course_get_contents', courseid=cid, **options)
                    if not isinstance(sections, list):
                        continue
                    modules = [item for section in sections if section.get('uservisible', True) and section.get('visible', True)
                               for item in section.get('modules', []) if item.get('uservisible', True)
                               and item.get('visible', True) and item.get('visibleoncoursepage', True)]
                    if self.uploads:
                        rows.extend(self.uploads.collect(cid, names[cid], (
                            (m['modname'], m['id'], m['name']) for m in modules if m.get('modname') in MATERIALS)))
                except (MoodleError, ValueError, KeyError, TypeError, AttributeError):
                    continue  # Optional course content must not discard the student's deadlines.
                for item in modules:
                    if item.get('modname') in ('assign', 'quiz') or (self.uploads and item.get('modname') in MATERIALS):
                        continue
                    add(f"module:{item['id']}", 'activity', item['name'], cid, item.get('description'),
                        f"/course/view.php?id={int(cid)}#module-{int(item['id'])}")
        if courses and {'mod_forum_get_course_forums', 'mod_forum_get_forum_discussions'} <= functions and time.monotonic() <= self.deadline - 10:
            forums = self.call('mod_forum_get_course_forums', **params)
            news = [forum for forum in forums if forum.get('type') == 'news'][:10]
            for forum in news:
                # Latest announcements supplement coursework without unbounded history reads.
                for page in range(2):
                    if time.monotonic() > self.deadline - 10:
                        break
                    discussions = self.call('mod_forum_get_forum_discussions', forumid=forum['id'], page=page, perpage=100).get('discussions', [])
                    for item in discussions:
                        add(f"announcement:{item['discussion']}", 'announcement', item['name'], forum['course'], item.get('message'),
                            f"/mod/forum/discuss.php?d={int(item['discussion'])}")
                    if len(discussions) < 100:
                        break
        if len(rows) > 10000:
            raise MoodleError('This account exceeds the synchronization activity limit.')
        return rows

