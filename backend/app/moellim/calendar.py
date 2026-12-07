"""Student-issued private calendar subscriptions. No campus password or OAuth key."""
import hashlib
import json
import re
from datetime import date, datetime, time, timedelta, timezone
from urllib.parse import urlsplit, urlunsplit, unquote
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
from icalendar import Calendar
import recurring_ical_events
from .client import MoodleError, plain
from .directory import canvas_tenant, university
from .network import request

PREFIX = 'ical:'
MAX_EVENTS = 2000


def feed_url(value, institution):
    if not isinstance(value, str) or not 20 <= len(value.strip()) <= 2000:
        raise MoodleError('Paste the private calendar subscription URL from your university portal.')
    value = value.strip()
    if value.startswith('webcal://'):
        value = 'https://' + value[9:]
    try:
        parsed, site = urlsplit(value), urlsplit(institution['siteUrl'])
        if (parsed.scheme != 'https' or not parsed.hostname or parsed.port not in (None, 443)
                or parsed.username or parsed.password or parsed.fragment
                or re.search(r'[\x00-\x20\x7f\\]', value)):
            raise ValueError()
        platform = institution['platform']
        hosts = {site.hostname, *institution.get('feedHosts', [])}
        # Canvas often gives its tenant hostname instead of the campus login alias.
        if parsed.hostname not in hosts and not (platform == 'canvas' and canvas_tenant(parsed.hostname)):
            raise ValueError()
        path = unquote(parsed.path)
        if '..' in path or '\\' in path or '%' in path:
            raise ValueError()
        if platform == 'canvas':
            valid = re.fullmatch(r'/feeds/calendars/user_[A-Za-z0-9_-]{8,250}\.ics', path) and not parsed.query
        elif platform in ('moodle', 'moellim'):
            valid = path == site.path.rstrip('/') + '/calendar/export_execute.php' and bool(parsed.query)
        elif platform == 'sakai':
            valid = path.startswith('/access/calendar/') and path.endswith('.ics')
        else:
            valid = False
        if not valid:
            raise ValueError()
    except (ValueError, TypeError):
        raise MoodleError('Use the private calendar feed from the selected university. A portal login or timetable page is not a calendar feed.') from None
    return urlunsplit(('https', parsed.hostname, parsed.path, parsed.query, ''))


def safe_link(value, fallback):
    try:
        parsed = urlsplit(str(value or ''))
        if parsed.scheme == 'https' and parsed.hostname and not parsed.username and not parsed.password:
            if '/feeds/' not in parsed.path and 'export_execute.php' not in parsed.path and '/access/calendar/' not in parsed.path:
                return str(value)[:1000]
    except ValueError:
        pass
    return fallback


def parse_calendar(content, institution, zone='UTC', now=None):
    now = now or datetime.now(timezone.utc)
    start, end = now - timedelta(days=30), now + timedelta(days=366)
    try:
        local_zone = ZoneInfo(zone)
        if not content.lstrip(b'\xef\xbb\xbf \r\n').startswith(b'BEGIN:VCALENDAR'):
            raise ValueError()
        calendar = Calendar.from_ical(content)
        events = calendar.walk('VEVENT')
        if len(events) > MAX_EVENTS:
            raise ValueError()
        series, budget = set(), len(events)
        for event in events:
            for dates in ('RDATE', 'EXDATE'):
                values = event.get(dates, [])
                values = values if isinstance(values, list) else [values]
                budget += sum(len(value.dts) for value in values)
            if event.get('RECURRENCE-ID'):
                series.add(str(event.get('UID', '')))
            rule = event.get('RRULE')
            if event.get('EXRULE'):
                raise ValueError()
            if not rule:
                continue
            frequency = str(rule.get('FREQ', [''])[0])
            projected = {'DAILY': 400, 'WEEKLY': 60, 'MONTHLY': 15, 'YEARLY': 3}.get(frequency)
            interval = int(rule.get('INTERVAL', [1])[0])
            count = int(rule.get('COUNT', [10000])[0])
            if (not projected or not 1 <= interval <= 3660 or not 1 <= count <= 10000
                    or any(len(rule.get(key, [])) > 1 for key in ('BYSECOND', 'BYMINUTE', 'BYHOUR'))
                    or any(len(value) > 366 for value in rule.values())):
                raise ValueError()
            multiplier = 1
            if frequency == 'WEEKLY':
                multiplier = max(1, len(rule.get('BYDAY', [])))
            elif frequency == 'MONTHLY':
                multiplier = max(1, len(rule.get('BYMONTHDAY', [])), min(31, len(rule.get('BYDAY', [])) * 5))
            elif frequency == 'YEARLY':
                multiplier = max(1, len(rule.get('BYMONTH', [])))
                if rule.get('BYMONTHDAY'):
                    months = len(rule.get('BYMONTH', [])) or 12
                    multiplier = min(366, months * len(rule['BYMONTHDAY']))
                if rule.get('BYDAY') or rule.get('BYYEARDAY') or rule.get('BYWEEKNO'):
                    multiplier = 366
            if rule.get('BYSETPOS'):
                multiplier = min(multiplier, len(rule['BYSETPOS']))
            initial = event.decoded('DTSTART')
            initial_date = initial.date() if isinstance(initial, datetime) else initial
            if initial_date < now.date() - timedelta(days=3660):
                raise ValueError()
            budget += min(count, projected * multiplier)
            series.add(str(event.get('UID', '')))
        if budget > MAX_EVENTS:
            raise ValueError()
        expanded = recurring_ical_events.of(calendar).between(start, end)
        if len(expanded) > MAX_EVENTS:
            raise ValueError()
        rows, groups = {}, {}
        for event in expanded:
            uid = str(event.get('UID', ''))
            if not uid or str(event.get('STATUS', '')).upper() == 'CANCELLED':
                continue
            when = event.decoded('DTSTART')
            due_date = when if isinstance(when, date) and not isinstance(when, datetime) else None
            if due_date:
                when = datetime.combine(due_date, time(23, 59, 59), local_zone)
            elif when.tzinfo is None:
                when = when.replace(tzinfo=local_zone)
            when = when.astimezone(timezone.utc)
            if not start <= when <= end:
                continue
            occurrence = str(event.decoded('RECURRENCE-ID', when)) if uid in series else ''
            key = 'ical:' + hashlib.sha256((uid + '\0' + occurrence).encode()).hexdigest()
            title = plain(event.get('SUMMARY') or 'University event')[:250]
            categories = event.get('CATEGORIES')
            course = plain(categories.cats[0])[:250] if hasattr(categories, 'cats') and categories.cats else ''
            suffix = re.search(r'\s+\[([^\]]+)\]$', title)
            if not course and suffix:
                course = suffix[1][:250]
                title = title[:suffix.start()]
            course = course or 'University calendar'
            group_key = 'course:ical:' + hashlib.sha256(course.encode()).hexdigest()
            groups[group_key] = dict(source_key=group_key, kind='course', title=course,
                course='', description='Calendar group from your feed. This is not a full course roster.',
                url=institution['siteUrl'], due_at=None)
            rows[key] = dict(source_key=key, kind='deadline', title=title, course=course,
                description=plain(event.get('DESCRIPTION')), url=safe_link(event.get('URL'), institution['siteUrl']),
                due_at=when.replace(tzinfo=None), due_date=due_date)
        if len(groups) > 100:
            raise ValueError()
        return [*groups.values(), *rows.values()]
    except (ValueError, TypeError, KeyError, OverflowError, ZoneInfoNotFoundError, AttributeError):
        raise MoodleError('This feed is invalid or exceeds the supported event/recurrence limits. Export a calendar with a shorter date range.') from None


class CalendarClient:
    def __init__(self, secret):
        try:
            self.config = json.loads(secret[len(PREFIX):])
            self.institution = university(self.config['institutionId'])
            self.url = feed_url(self.config['url'], self.institution)
            if self.institution['id'] == 'other-canvas':
                self.institution = {**self.institution, 'siteUrl': 'https://' + urlsplit(self.url).hostname}
        except (KeyError, ValueError, TypeError):
            raise MoodleError('Reconnect your university calendar.') from None
        self.not_modified = False

    def activities(self, user_id=None):
        headers = {}
        if self.config.get('etag'):
            headers['If-None-Match'] = self.config['etag']
        if self.config.get('lastModified'):
            headers['If-Modified-Since'] = self.config['lastModified']
        response = request(self.url, headers=headers)
        if response.status_code == 304:
            self.not_modified = True
            return None
        if response.status_code != 200:
            raise MoodleError('The university calendar is unavailable or its link has expired. Generate a fresh private calendar link and reconnect.')
        rows = parse_calendar(response.content, self.institution, self.config.get('timezone', 'UTC'))
        for field, header in [('etag', 'ETag'), ('lastModified', 'Last-Modified')]:
            value = next((v for k, v in response.headers.items() if k.lower() == header.lower()), None)
            self.config[field] = value[:250] if value and not re.search(r'[\r\n]', value) else None
        return rows

    def secret(self):
        return PREFIX + json.dumps(self.config, separators=(',', ':'))
