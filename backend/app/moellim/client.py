"""Server-side Moodle REST client. Credentials never appear in URLs or errors."""
from datetime import datetime, timezone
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
        raise MoodleError('Moellim token encryption is not configured on the server.', 503) from None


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
        current_app.logger.info('Moellim request rejected (%s).', code if code in ERROR_MESSAGES else 'unrecognized_error')
        error_type = MoodleAPIUnavailable if code in ('servicenotavailable', 'enablewsdescription', 'webservicenotenabled', 'cannotcreatetoken', 'cannotcreatetokenforuser') else MoodleError
        raise error_type(message, 400)
    return result


def token_from_credentials(username, password):
    service = current_app.config.get('MOODLE_SERVICE', 'moodle_mobile_app')
    if service == 'moodle_mobile_app':
        try:
            config = post('/lib/ajax/service.php?info=tool_mobile_get_public_config',
                          [{'index': 0, 'methodname': 'tool_mobile_get_public_config', 'args': {}}], json_body=True)
        except MoodleError:
            config = None  # Older sites may not expose public configuration. Try the token endpoint.
        if isinstance(config, list) and config and not config[0].get('error'):
            enabled = config[0].get('data', {}).get('enablemobilewebservice')
            if enabled in (0, False, '0'):
                raise MoodleAPIUnavailable('Moellim has disabled its mobile API service. University credentials cannot issue a token for this service until the Riphah LMS administrator enables it. You can also use an authorized token for another enabled service.')
    result = post('/login/token.php', {'username': username, 'password': password,
                                     'service': service})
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
    def call(self, function, **params):
        return post('/webservice/rest/server.php', {'wstoken': self.token, 'wsfunction': function,
                    'moodlewsrestformat': 'json', **params}, site=self.site)
    def activities(self, user_id):
        info = self.call('core_webservice_get_site_info')
        self.identity = info
        functions = {entry['name'] for entry in info.get('functions', [])}
        required = {'core_enrol_get_users_courses', 'core_course_get_contents',
                    'mod_assign_get_assignments', 'mod_quiz_get_quizzes_by_courses',
                    'mod_forum_get_course_forums', 'mod_forum_get_forum_discussions', 'core_calendar_get_calendar_events'}
        missing = required - functions
        if missing:
            raise MoodleError('The Moodle service is missing required functions: ' + ', '.join(sorted(missing))[:380])
        courses = self.call('core_enrol_get_users_courses', userid=user_id)
        names = {course['id']: plain(course['fullname']) for course in courses}
        params = {f'courseids[{i}]': course['id'] for i, course in enumerate(courses)}
        rows = [{'source_key': f"course:{int(c['id'])}", 'kind': 'course',
                 'title': plain(c['fullname'])[:250], 'course': plain(c.get('shortname'))[:250],
                 'description': plain(c.get('summary')), 'url': self.site + f"/course/view.php?id={int(c['id'])}",
                 'due_at': None} for c in courses]
        def add(key, kind, title, course_id, description, path, due=None):
            rows.append({'source_key': key, 'kind': kind, 'title': plain(title)[:250],
                         'course': names.get(course_id, 'Moellim')[:250], 'description': plain(description),
                         'url': self.site + path, 'due_at': timestamp(due)})
        if courses:
            for course in self.call('mod_assign_get_assignments', **params).get('courses', []):
                for item in course.get('assignments', []):
                    add(f"assign:{item['id']}", 'assignment', item['name'], course['id'], item.get('intro'),
                        f"/mod/assign/view.php?id={int(item['cmid'])}", item.get('duedate'))
                    if 'mod_assign_get_submission_status' in functions:
                        try:
                            status = self.call('mod_assign_get_submission_status', assignid=int(item['id']), userid=user_id).get('lastattempt', {})
                            submission = status.get('teamsubmission') or status.get('submission') or {}
                            if submission.get('status') in ('submitted', 'draft', 'new', 'reopened'):
                                rows[-1]['submission_state'] = submission['status'] == 'submitted'
                        except MoodleError:
                            pass  # A limited API token must not turn an unknown status into done.

            for item in self.call('mod_quiz_get_quizzes_by_courses', **params).get('quizzes', []):
                add(f"quiz:{item['id']}", 'quiz', item['name'], item['course'], item.get('intro'),
                    f"/mod/quiz/view.php?id={int(item['coursemodule'])}", item.get('timeclose'))
            for course in courses:
                for section in self.call('core_course_get_contents', courseid=course['id']):
                    for item in section.get('modules', []):
                        if item.get('uservisible', True) and item.get('modname') not in ('assign', 'quiz'):
                            add(f"module:{item['id']}", 'activity', item['name'], course['id'], item.get('description'),
                                f"/course/view.php?id={int(course['id'])}#module-{int(item['id'])}")
            for forum in self.call('mod_forum_get_course_forums', **params):
                if forum.get('type') != 'news':
                    continue
                page = 0
                while True:
                    discussions = self.call('mod_forum_get_forum_discussions', forumid=forum['id'], page=page, perpage=100).get('discussions', [])
                    for item in discussions:
                        add(f"announcement:{item['discussion']}", 'announcement', item['name'], forum['course'], item.get('message'),
                            f"/mod/forum/discuss.php?d={int(item['discussion'])}")
                    if len(discussions) < 100:
                        break
                    page += 1
                    if page > 100:
                        raise MoodleError('Too many announcements to synchronize in one run.')
        now = int(datetime.now(timezone.utc).timestamp())
        events = self.call('core_calendar_get_calendar_events', **{'options[timestart]': now - 86400,
                          'options[timeend]': now + 366 * 86400, **{f'events[courseids][{i}]': course['id'] for i, course in enumerate(courses)}}).get('events', [])
        for item in events:
            if item.get('modulename') in ('assign', 'quiz'):
                continue
            add(f"event:{item['id']}", 'deadline', item['name'], item.get('courseid'), item.get('description'),
                f"/calendar/view.php?view=day&time={int(item['timestart'])}", item.get('timestart'))
        return rows
