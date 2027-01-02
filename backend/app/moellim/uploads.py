"""Read student-visible course headings, never the files or forum posts."""
import json
import re
import time
from urllib.parse import parse_qs, urljoin, urlsplit

from lxml import etree, html

from .client import MoodleError, base_url, plain


MATERIALS = frozenset({'resource', 'folder', 'page', 'book', 'url', 'imscp', 'scorm', 'h5pactivity'})
STATE_METHOD = 'core_courseformat_get_state'
MAX_COURSES = 10
BATCH_SIZE = 5


def module_id(value):
    if not re.fullmatch(r'[1-9][0-9]{0,17}', str(value)):
        raise ValueError('Invalid course module ID')
    return int(value)


def state_modules(data, course_id):
    # Moodle returns a JSON string inside the AJAX response envelope.
    state = json.loads(data) if isinstance(data, str) else data
    if module_id(state['course']['id']) != course_id or not isinstance(state['cm'], list):
        raise ValueError('Unexpected course state')
    for cm in state['cm']:
        if cm['uservisible'] not in (True, 1) or cm['visible'] not in (True, 1) or cm.get('stealth'):
            continue
        yield cm['module'], cm['id'], cm['name']


def page_modules(response, course_id):
    """Fallback for campuses without the AJAX method. Only accept actual course activities."""
    if 'text/html' not in response.headers.get('Content-Type', '').lower():
        raise ValueError('Expected a course page')
    body = html.document_fromstring(response.text).find('body')
    if (body is None or not body.get('id', '').startswith('page-course-view-')
            or f'course-{course_id}' not in body.classes or 'notloggedin' in body.classes):
        raise ValueError('Unexpected course page')
    origin = urlsplit(base_url())
    for row in body.iter('li'):
        if 'activity' not in row.classes or 'hidden' in row.attrib or 'hidden' in row.classes:
            continue
        for link in row.iter('a'):
            if 'aalink' not in link.classes or 'dimmed' in link.classes:
                continue
            target = urlsplit(urljoin(base_url(), link.get('href', '')))
            match = re.fullmatch(r'/mod/([a-z0-9]+)/view\.php', target.path)
            ids = parse_qs(target.query, keep_blank_values=True).get('id', [])
            if ((target.scheme, target.netloc) != (origin.scheme, origin.netloc)
                    or not match or match[1] not in MATERIALS or len(ids) != 1
                    or row.get('id') != 'module-' + ids[0]):
                continue
            name = next((node for node in link.iter('span') if 'instancename' in node.classes), None)
            if name is None:
                continue
            for node in list(name.iterdescendants()):
                if 'accesshide' in node.classes or 'visually-hidden' in node.classes:
                    node.drop_tree()
            yield match[1], ids[0], name.text_content()
            break


class UploadScan:
    """Keep the rotation and first successful scan of each course in connection metadata."""
    def __init__(self, state):
        self.known = set(state.get('courses', []))
        self.cursor = state.get('cursor', 0)
        self.silent = set()
        self.checked = 0
        self.selected = 0

    def state(self):
        return {'courses': sorted(self.known), 'cursor': self.cursor,
                'checked': self.checked, 'selected': self.selected}

    def select_courses(self, courses, limit=MAX_COURSES):
        ids = sorted(courses)
        self.known.intersection_update(ids)
        self.selected = min(limit, len(ids))
        start = next((i for i, cid in enumerate(ids) if cid > self.cursor), 0)
        return (ids[start:] + ids[:start])[:limit]

    def collect(self, cid, course, modules):
        # Complete validation before recording a baseline. A failed scan must not
        # make old material look new when a previously unavailable course recovers.
        rows = {}
        for kind, value, name in modules:
            if kind not in MATERIALS:
                continue
            ident = module_id(value)
            title = plain(name)[:250]
            if not title:
                continue
            key = f'module:{ident}'
            rows[key] = dict(source_key=key, kind='material', title=title, course=course[:250],
                             description='', due_at=None, url=base_url() + f'/mod/{kind}/view.php?id={ident}')
            if len(rows) > 1000:
                raise ValueError('Course is too large')
        if cid not in self.known:
            self.silent.update(rows)
            self.known.add(cid)
        self.checked += 1
        return list(rows.values())

    def web_rows(self, client, courses):
        names = {int(row['source_key'].split(':')[1]): row['title'] for row in courses}
        selected = self.select_courses(names)
        deadline = time.monotonic() + 20
        rows = []
        for _ in range(MAX_COURSES // BATCH_SIZE):
            if not selected or time.monotonic() >= deadline:
                break
            batch, selected = selected[:BATCH_SIZE], selected[BATCH_SIZE:]
            requests = [{'index': index, 'methodname': STATE_METHOD, 'args': {'courseid': cid}}
                        for index, cid in enumerate(batch)]
            self.cursor = batch[-1]
            try:
                reply = client.request('POST', '/lib/ajax/service.php', optional=True,
                    params={'sesskey': client.sesskey, 'info': STATE_METHOD}, json=requests).json()
            except (MoodleError, ValueError):
                continue
            if not isinstance(reply, list) or not reply or len(reply) > len(batch):
                continue
            # Moodle can stop a signed-in batch at the first error. Resume at
            # the next course within this budget or on the following sync.
            if len(reply) < len(batch):
                selected = batch[len(reply):] + selected
                self.cursor = batch[len(reply) - 1]
            for cid, result in zip(batch, reply):
                try:
                    if result.get('error'):
                        # Never retry an access denial, expired login or network failure as a page read.
                        if result.get('exception', {}).get('errorcode') not in {
                                'invalidfunction', 'functionnotfound', 'servicenotavailable', 'servicenotfound'}:
                            continue
                        if time.monotonic() >= deadline:
                            break
                        page = client.request('GET', f'/course/view.php?id={cid}', optional=True)
                        modules = page_modules(page, cid)
                    else:
                        modules = state_modules(result['data'], cid)
                    rows.extend(self.collect(cid, names[cid], modules))
                except (MoodleError, ValueError, KeyError, TypeError, AttributeError, etree.LxmlError):
                    continue
        return rows
