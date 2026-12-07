"""Approved LMS adapters. No credentials are sent to user-supplied hosts."""
import json
import os
from datetime import datetime, timezone
from urllib.parse import urlsplit
import requests
from flask import current_app
from .client import base_url, plain, MoodleError


def sites():
    result = [{'provider': 'moellim', 'name': 'Moellim · Riphah', 'url': base_url()},
              {'provider': 'moodle', 'name': 'Moodle', 'url': base_url()},
              {'provider': 'canvas', 'name': 'Canvas', 'url': 'https://canvas.instructure.com'}]
    try:
        extra = json.loads(current_app.config.get('UNIVERSITY_SITES') or os.getenv('UNIVERSITY_SITES', '[]'))
        for site in extra:
            url = site['url'].rstrip('/')
            parsed = urlsplit(url)
            if site['provider'] in ('moodle', 'canvas') and parsed.scheme == 'https' and parsed.hostname and not (parsed.username or parsed.password or parsed.query or parsed.fragment):
                result.append({'provider': site['provider'], 'name': str(site.get('name', site['provider']))[:100], 'url': url})
    except (ValueError, TypeError, KeyError):
        raise MoodleError('University server configuration is invalid.', 503) from None
    return result


def approved_site(provider, url=None):
    options = [site for site in sites() if site['provider'] == provider]
    if not options:
        raise MoodleError('Choose a supported university platform.')
    url = url.rstrip('/') if isinstance(url, str) else options[0]['url']
    from .directory import institution_for_site, safe_origin, canvas_tenant
    reviewed = institution_for_site(provider, url)
    if reviewed and reviewed['methods']:
        return url
    origin = safe_origin(url)
    if provider == 'canvas' and origin and canvas_tenant(urlsplit(origin).hostname):
        return origin
    if not any(site['url'] == url for site in options):
        raise MoodleError('This university server is not approved. Ask the Compose administrator to add its HTTPS address.')
    return url


class CanvasClient:
    def __init__(self, token, site):
        self.token, self.site = token, site

    def get(self, path):
        # Same-host redirects and pagination only. Tokens never enter query strings.
        try:
            response = requests.get(self.site + path, headers={'Authorization': 'Bearer ' + self.token},
                                    timeout=(5, 25), allow_redirects=False)
            if response.status_code != 200 or len(response.content) > 10_000_000:
                raise ValueError()
            return response.json()
        except (requests.RequestException, ValueError):
            raise MoodleError('Canvas could not authorize this request. Check the server and token permissions.', 400) from None

    def listing(self, path):
        result = []
        for page in range(1, 101):
            rows = self.get(path + ('&' if '?' in path else '?') + f'per_page=100&page={page}')
            if not isinstance(rows, list):
                raise MoodleError('Canvas returned an invalid activity list.')
            result.extend(rows)
            if len(rows) < 100:
                return result
        raise MoodleError('This Canvas account exceeds the synchronization page limit.')

    def profile(self):
        profile = self.get('/api/v1/users/self/profile')
        return {'userid': profile['id'], 'fullname': profile.get('name', 'Canvas account'),
                'username': profile.get('login_id', '')}

    def activities(self, user_id):
        self.identity = self.profile()
        result = []
        for course in self.listing('/api/v1/courses?enrollment_state=active'):
            cid = int(course['id'])
            name = plain(course.get('name') or course.get('course_code'))[:250]
            result.append({'source_key': f'course:{cid}', 'kind': 'course', 'title': name,
                'course': plain(course.get('course_code'))[:250], 'description': '',
                'url': self.site + f'/courses/{cid}', 'due_at': None})
            for item in self.listing(f'/api/v1/courses/{cid}/assignments'):
                if item.get('published') is False:
                    continue
                due = item.get('due_at')
                due = datetime.fromisoformat(due.replace('Z', '+00:00')).astimezone(timezone.utc).replace(tzinfo=None) if due else None
                result.append({'source_key': f"assign:{int(item['id'])}", 'kind': 'quiz' if item.get('is_quiz_assignment') else 'assignment',
                    'title': plain(item['name'])[:250], 'course': name, 'description': plain(item.get('description')),
                    'url': self.site + f"/courses/{cid}/assignments/{int(item['id'])}", 'due_at': due})
        return result
