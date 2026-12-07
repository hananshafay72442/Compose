"""Reviewed university metadata, loaded once per process and kept out of the database."""
import json
from functools import lru_cache
from pathlib import Path
from urllib.parse import urlsplit
from .client import MoodleError


@lru_cache(maxsize=1)
def universities():
    return json.loads(Path(__file__).with_name('universities.json').read_text(encoding='utf-8'))


def university(identifier):
    if not isinstance(identifier, str):
        raise MoodleError('Choose a university from the directory.')
    options = directory_entries() if identifier.startswith('configured-') else universities()
    entry = next((item for item in options if item['id'] == identifier), None)
    if not entry:
        raise MoodleError('Choose a university from the directory.')
    return entry


def institution_for_site(provider, site):
    return next((item for item in universities() if item['platform'] == provider
                 and item['siteUrl'] == site), None)


def canvas_tenant(host):
    # Exactly one institution label. Excludes infrastructure and login hosts.
    import re
    return bool(re.fullmatch(r'[a-z0-9][a-z0-9-]*\.instructure\.com', host or '')) and host not in {
        'login.instructure.com', 'community.instructure.com', 'status.instructure.com'}


def safe_origin(value):
    try:
        parts = urlsplit(value)
        if (parts.scheme != 'https' or not parts.hostname or parts.port not in (None, 443)
                or parts.username or parts.password or parts.query or parts.fragment
                or parts.path not in ('', '/')):
            return None
        return 'https://' + parts.hostname
    except (ValueError, TypeError):
        return None


def directory_entries():
    from hashlib import sha256
    from .providers import sites
    entries = list(universities())
    known = {(item['platform'], item['siteUrl']) for item in entries}
    for configured in sites()[3:]:
        identity = (configured['provider'], configured['url'])
        if identity in known:
            continue
        known.add(identity)
        identifier = 'configured-' + sha256(':'.join(identity).encode()).hexdigest()[:16]
        methods = ['calendar'] if identity[0] == 'canvas' else ['credentials', 'calendar', 'token']
        entries.append(dict(id=identifier, name=configured['name'], country='ZZ',
            platform=identity[0], siteUrl=identity[1], methods=methods,
            verification='administrator-configured', checkedAt='Server configuration',
            sources=[identity[1]], note='Approved by your Compose administrator. Personal access and available services are checked when you connect.'))
    return entries
