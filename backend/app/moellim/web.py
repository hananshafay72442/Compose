"""Moodle dashboard session fallback when the university disables token issuance.

Only session cookies are retained, encrypted by the connection layer. Passwords
are used for login once. Course headings supplement the dashboard pending-work timeline.
"""
import json
import re
from datetime import datetime, timezone
from html import unescape
from html.parser import HTMLParser
from urllib.parse import urljoin, urlsplit, parse_qs
import requests
from flask import current_app
from .client import MoodleError, base_url, plain, timestamp

PREFIX = 'web-session:'


class LoginForm(HTMLParser):
    def __init__(self):
        super().__init__()
        self.token = None
        self.has_password = False
        self.challenge = False

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == 'input' and attrs.get('name') == 'logintoken':
            self.token = attrs.get('value')
        if tag == 'input' and (attrs.get('name') == 'password' or attrs.get('type') == 'password'):
            self.has_password = True
        if (tag == 'input' and attrs.get('name', '').lower() in ('captcha', 'recaptcha_response_field', 'g-recaptcha-response', 'h-captcha-response', 'otp')) or 'g-recaptcha' in (attrs.get('class') or '').split() or 'h-captcha' in (attrs.get('class') or '').split():
            self.challenge = True


class ProfileName(HTMLParser):
    """Read the heading of the authenticated user's own Moodle profile."""
    def __init__(self):
        super().__init__()
        self.depth = 0
        self.header_depth = None
        self.heading_depth = None
        self.parts = []

    def handle_starttag(self, tag, attrs):
        if tag in ('img', 'meta', 'link', 'input', 'br', 'hr', 'source', 'wbr'):
            return
        self.depth += 1
        if 'page-header-headings' in dict(attrs).get('class', '').split():
            self.header_depth = self.depth
        if tag == 'h1' and self.header_depth is not None:
            self.heading_depth = self.depth

    def handle_endtag(self, tag):
        if tag in ('img', 'meta', 'link', 'input', 'br', 'hr', 'source', 'wbr'):
            return
        if self.depth == self.heading_depth:
            self.heading_depth = None
        if self.depth == self.header_depth:
            self.header_depth = None
        self.depth = max(0, self.depth - 1)

    def handle_data(self, data):
        if self.heading_depth is not None:
            self.parts.append(data)


class WebClient:
    def __init__(self, secret=None):
        self.session = requests.Session()
        self.session.headers['User-Agent'] = 'Compose Moellim Integration'
        self.sesskey = None
        self.username = None
        self.uploads = None
        if secret:
            data = json.loads(secret.removeprefix(PREFIX))
            self.sesskey, self.username = data['sesskey'], data['username']
            for cookie in data['cookies']:
                self.session.cookies.set(cookie['name'], cookie['value'], domain=cookie['domain'], path=cookie['path'], secure=True)

    def request(self, method, path, *, optional=False, **kwargs):
        # Follow only same-origin HTTPS redirects; never forward login/session
        # material to a different host or downgrade to HTTP.
        url = base_url() + path
        origin = urlsplit(base_url())
        try:
            for _ in range(6):
                response = self.session.request(method, url, timeout=(3, 7) if optional else (5, 20),
                                                allow_redirects=False, **kwargs)
                if response.status_code in (301, 302, 303, 307, 308):
                    if optional:
                        raise ValueError()
                    url = urljoin(url, response.headers.get('Location', ''))
                    target = urlsplit(url)
                    if (target.scheme, target.netloc) != (origin.scheme, origin.netloc):
                        raise MoodleError('Moellim redirected to an external sign-in service. Use an authorized API token instead.')
                    if response.status_code in (301, 302, 303):
                        method, kwargs = 'GET', {}
                    continue
                if response.status_code != 200 or len(response.content) > 10_000_000:
                    raise ValueError()
                return response
            raise ValueError()
        except (requests.RequestException, ValueError):
            raise MoodleError('Moellim could not be reached. Please try again.', 502) from None

    def login(self, username, password):
        parser = LoginForm()
        parser.feed(self.request('GET', '/login/index.php').text)
        form = {'username': username, 'password': password}
        if parser.token:
            form['logintoken'] = parser.token
        self.request('POST', '/login/index.php', data=form)
        dashboard = self.request('GET', '/my/').text
        returned = LoginForm()
        returned.feed(dashboard)
        key = re.search(r'"sesskey"\s*:\s*"([\w]+)"', dashboard)
        # A login page may contain a guest sesskey too. Course AJAX validation
        # below is required before this session can be saved.
        if not key or returned.has_password:
            if returned.challenge:
                current_app.logger.warning('Moellim connection rejected: interactive challenge required.')
                raise MoodleError('Moellim requires an additional sign-in step. Open Moellim directly and follow its instructions. If the challenge persists, use a university-authorized API token.')
            current_app.logger.warning('Moellim connection rejected: authenticated dashboard not established.')
            raise MoodleError('Moellim did not accept this sign-in. Use your SAP ID and Moellim password (not your Compose password). Check that you can sign in on Moellim directly.')
        self.sesskey, self.username = key.group(1), username.strip().casefold()
        courses = self.courses()
        name = re.search(r'class=[\"\']usertext[^\"\']*[\"\'][^>]*>(.*?)<', dashboard, re.S)
        uid = re.search(r'"userid"\s*:\s*(\d+)', dashboard)
        return {'userid': int(uid.group(1)) if uid else 0,
                'username': username.strip(),
                'fullname': (plain(unescape(name.group(1))) if name else self.profile_name()) or username.strip()}, courses

    def profile_name(self):
        try:
            parser = ProfileName()
            parser.feed(self.request('GET', '/user/profile.php').text)
            name = plain(' '.join(parser.parts))[:200]
            if name and name.casefold() not in ('profile', 'dashboard', 'log in', 'login', (self.username or '').casefold()):
                return name
        except MoodleError:
            pass  # Missing profile metadata must not break an otherwise valid sync.
        return None

    def secret(self):
        host = urlsplit(base_url()).hostname
        cookies = [{'name': c.name, 'value': c.value, 'domain': c.domain, 'path': c.path}
                   for c in self.session.cookies if c.domain.lstrip('.') == host]
        if not cookies:
            raise MoodleError('Moellim did not establish a reusable session. Use an API token instead.')
        return PREFIX + json.dumps({'sesskey': self.sesskey, 'username': self.username, 'cookies': cookies})

    def courses(self):
        method = 'core_course_get_enrolled_courses_by_timeline_classification'
        result = []
        for page in range(100):
            response = self.request('POST', '/lib/ajax/service.php',
                params={'sesskey': self.sesskey, 'info': method},
                json=[{'index': 0, 'methodname': method, 'args': {
                    'classification': 'all', 'limit': 100, 'offset': page * 100, 'sort': 'fullname'}}])
            try:
                payload = response.json()
                if not isinstance(payload, list) or len(payload) != 1 or payload[0].get('error'):
                    raise ValueError()
                courses = payload[0]['data']['courses']
                if not isinstance(courses, list):
                    raise ValueError()
                for course in courses:
                    cid = int(course['id'])
                    result.append({'source_key': f'course:{cid}', 'kind': 'course',
                        'title': plain(course['fullname'])[:250], 'course': plain(course.get('shortname'))[:250],
                        'description': plain(course.get('summary')), 'due_at': None,
                        'url': base_url() + f'/course/view.php?id={cid}'})
            except (ValueError, KeyError, TypeError, AttributeError):
                raise MoodleError('Moellim could not load courses. Your university session may have expired. Disconnect and reconnect with University Credentials.') from None
            if len(courses) < 100:
                return result
        raise MoodleError('Moellim returned too many courses to synchronize in one run.')

    def pending_work(self):
        method = 'core_calendar_get_action_events_by_timesort'
        result, seen, cursor = [], set(), 0
        end = int(datetime.now(timezone.utc).timestamp()) + 366 * 86400
        for _ in range(100):
            response = self.request('POST', '/lib/ajax/service.php',
                params={'sesskey': self.sesskey, 'info': method},
                json=[{'index': 0, 'methodname': method, 'args': {
                    'timesortfrom': 0, 'timesortto': end, 'aftereventid': cursor,
                    'limitnum': 50, 'limittononsuspendedevents': True}}])
            try:
                payload = response.json()
                if not isinstance(payload, list) or len(payload) != 1 or payload[0].get('error'):
                    raise ValueError()
                data = payload[0]['data']
                events = data['events']
                if not isinstance(events, list):
                    raise ValueError()
                for event in events:
                    event_id = int(event['id'])
                    if event_id in seen:
                        raise ValueError()
                    seen.add(event_id)
                    # Opening dates are not submission deadlines. Respect Moodle
                    # visibility and the timeline's current-user action filter.
                    if not event.get('visible', True) or event.get('eventtype') == 'open':
                        continue
                    due = timestamp(event.get('timestart'))
                    if not due:
                        continue
                    module = event.get('modulename')
                    kind = {'assign': 'assignment', 'quiz': 'quiz'}.get(module, 'deadline')
                    course = event.get('course') or {}
                    # Construct safe links; never store action/edit URLs, which
                    # can include Moodle's sesskey or other private parameters.
                    cmid = int(event.get('instance') or 0)
                    path = (f'/mod/{module}/view.php?id={cmid}' if module in ('assign', 'quiz') and cmid
                            else f'/calendar/view.php?view=day&time={int(event["timestart"])}')
                    # Prefer Moodle's actual module URL; retain only the numeric id.
                    for candidate in (event.get('url'), (event.get('action') or {}).get('url')):
                        if isinstance(candidate, str):
                            parsed = urlsplit(urljoin(base_url(), candidate))
                            ids = parse_qs(parsed.query).get('id', [])
                            if parsed.netloc == urlsplit(base_url()).netloc and parsed.scheme == 'https' and parsed.path == f'/mod/{module}/view.php' and len(ids) == 1 and ids[0].isdigit():
                                path = parsed.path + '?id=' + str(int(ids[0]))
                                break
                    result.append({'source_key': f'web-event:{event_id}', 'kind': kind,
                        'title': plain(event.get('activityname') or event['name'])[:250],
                        'course': plain(course.get('fullname') or course.get('shortname') or 'Moellim')[:250],
                        'description': plain(event.get('description')), 'url': base_url() + path, 'due_at': due})
                if len(events) < 50:
                    return result
                next_cursor = int(data['lastid'])
                if next_cursor == cursor or next_cursor not in seen:
                    raise ValueError()
                cursor = next_cursor
            except (ValueError, KeyError, TypeError, AttributeError, OverflowError, OSError):
                raise MoodleError('Moellim could not load pending work. Try Sync now; if this persists, reconnect your university account. Existing imports have been kept.') from None
        raise MoodleError('Moellim returned too many pending activities. Existing imports have been kept.')

    def activities(self, user_id):
        courses = self.courses()
        rows = courses + self.pending_work()
        if self.uploads is not None:
            rows.extend(self.uploads.web_rows(self, courses))
        return rows

    def close(self):
        self.session.close()
