"""Read only the signed-in student's submission status; never infer it from absence."""
from html.parser import HTMLParser
from urllib.parse import urlsplit, parse_qs
from sqlalchemy import select
from ..extensions import db
from ..models import RoomDeadline, RoomMember
from .models import MoodleActivity, UniversityRoomDeadline
from .client import MoodleError
from .web import WebClient


class SubmissionStatus(HTMLParser):
    def __init__(self):
        super().__init__()
        self.status = None

    def handle_starttag(self, tag, attrs):
        if tag != 'td':
            return
        classes = set(dict(attrs).get('class', '').split())
        if 'submissionstatussubmitted' in classes:
            self.status = True
        elif classes & {'submissionstatusdraft', 'submissionstatusnew', 'submissionstatusreopened'}:
            self.status = False


def assignment_path(url, site):
    try:
        target, origin = urlsplit(url), urlsplit(site)
        ids = parse_qs(target.query).get('id', [])
        if ((target.scheme, target.netloc) != (origin.scheme, origin.netloc)
                or target.path != '/mod/assign/view.php' or len(ids) != 1
                or not ids[0].isascii() or not ids[0].isdigit()):
            return None
        return target.path + '?id=' + str(int(ids[0]))
    except (TypeError, ValueError):
        return None


def candidates(user_id):
    rows = [dict(source_key=r.source_key, kind=r.kind, title=r.title, course=r.course,
                 description=r.description, url=r.url, due_at=r.due_at,
                 _origin_key=r.origin_key, _stored=True)
            for r in db.session.scalars(select(MoodleActivity).where(
                MoodleActivity.user_id == user_id, MoodleActivity.kind == 'assignment'))]
    shared = db.session.execute(select(RoomDeadline, UniversityRoomDeadline.source_key)
        .join(UniversityRoomDeadline, UniversityRoomDeadline.deadline_id == RoomDeadline.id)
        .join(RoomMember, RoomMember.room_id == RoomDeadline.room_id)
        .where(RoomMember.user_id == user_id, RoomDeadline.due_at >= RoomMember.joined_at)
        .order_by(RoomDeadline.due_at.desc(), RoomDeadline.id.desc())).all()
    import re
    for row, identity in shared:
        urls = re.findall(r'https://[^\s<>]+', row.description)
        for url in urls:
            if '/mod/assign/view.php?' in url:
                rows.append(dict(source_key='shared:' + identity, _origin_key=identity,
                    kind='assignment', title=row.title, course='Shared university work',
                    description='', url=url, due_at=row.due_at))
                break
    return rows


def reconcile_web(client, rows, previous, site, now):
    current = {r['source_key']: r for r in rows}
    extra, stored = {}, set()
    for item in previous:
        key = item['source_key']
        if item.pop('_stored', False):
            stored.add(key)
        if key not in current:
            extra.setdefault(key, item)
    checks = {}
    for item in [*rows, *extra.values()]:
        if item['kind'] == 'assignment' and (path := assignment_path(item['url'], site)):
            checks.setdefault(path, []).append(item)
    checks = list(checks.items())
    # Spread unusually large accounts across sync cycles instead of flooding Moodle.
    if len(checks) > 40:
        offset = (int(now.timestamp()) // 300 * 40) % len(checks)
        checks = (checks + checks)[offset:offset + 40]
    for path, items in checks:
        try:
            parser = SubmissionStatus()
            parser.feed(client.request('GET', path).text)
        except MoodleError:
            continue  # Unknown status leaves the last confirmed status intact.
        if parser.status is None:
            continue
        personal = [item for item in items
                    if item['source_key'] in stored or not item['source_key'].startswith('shared:')]
        for item in personal or items[:1]:
            item['submission_state'] = parser.status
            if item['source_key'] not in current:
                rows.append(item)
                current[item['source_key']] = item
    return rows
