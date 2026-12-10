"""Stable identities for Moodle links that contain a course module ID."""
from hashlib import sha256
from urllib.parse import parse_qs, urlsplit


def module_link_key(url, kind=None):
    if kind not in (None, 'assignment', 'quiz'):
        return None
    try:
        parsed = urlsplit(url)
        paths = {'assignment': '/mod/assign/view.php', 'quiz': '/mod/quiz/view.php'}
        if (parsed.scheme not in ('http', 'https') or not parsed.hostname
                or parsed.username or parsed.password
                or not any(parsed.path.endswith(path) for path in paths.values())
                or (kind and not parsed.path.endswith(paths[kind]))):
            return None
        ids = parse_qs(parsed.query, keep_blank_values=True).get('id', [])
        if len(ids) != 1 or not ids[0].isascii() or not ids[0].isdigit():
            return None
        code = ids[0].lstrip('0')
        if not code:
            return None
        default_port = 443 if parsed.scheme == 'https' else 80
        port = parsed.port
        host = parsed.hostname if port in (None, default_port) else f'{parsed.hostname}:{port}'
        return sha256(f'{host}{parsed.path}?id={code}'.encode()).hexdigest()
    except ValueError:
        return None


def shared_link_key(description):
    # University sharing stores its source URL on the last line.
    return module_link_key(description.rsplit('\n', 1)[-1].strip())
