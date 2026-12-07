"""Bounded HTTPS reads pinned to a public address while retaining TLS host checks."""
import ipaddress
import json
import socket
import time
from dataclasses import dataclass
from threading import BoundedSemaphore
from urllib.parse import urlencode, urlsplit
import urllib3
from urllib3.connection import HTTPSConnection
from urllib3.util.connection import create_connection
from .client import MoodleError

MAX_BYTES = 2_000_000
_slots = BoundedSemaphore(4)


@dataclass
class Response:
    status_code: int
    headers: dict
    content: bytes

    def json(self):
        return json.loads(self.content)


def public_address(host):
    try:
        addresses = list(dict.fromkeys(entry[4][0] for entry in socket.getaddrinfo(
            host, 443, type=socket.SOCK_STREAM)))
        if not addresses or any(not ipaddress.ip_address(address).is_global for address in addresses):
            raise ValueError()
        return next((address for address in addresses if ipaddress.ip_address(address).version == 4), addresses[0])
    except (ValueError, OSError):
        raise MoodleError('The university address could not be safely resolved.', 502) from None


def request(url, *, method='GET', data=None, json_data=None, headers=None):
    try:
        target = urlsplit(url)
        if (target.scheme != 'https' or not target.hostname or target.username or target.password
                or target.port not in (None, 443) or target.fragment
                or any(ord(character) < 32 for character in url)):
            raise ValueError()
    except (ValueError, TypeError):
        raise MoodleError('Use a valid HTTPS university address.') from None
    if not _slots.acquire(blocking=False):
        raise MoodleError('University connections are busy. Please try again shortly.', 503)
    pool = response = None
    try:
        address = public_address(target.hostname)

        class PinnedConnection(HTTPSConnection):
            def _new_conn(self):
                return create_connection((address, self.port), self.timeout,
                    source_address=self.source_address, socket_options=self.socket_options)

        pool = urllib3.HTTPSConnectionPool(target.hostname, port=443,
            cert_reqs='CERT_REQUIRED', assert_hostname=target.hostname,
            timeout=urllib3.Timeout(connect=4, read=10), maxsize=1)
        pool.ConnectionCls = PinnedConnection
        request_headers = {'Accept': 'text/calendar, application/json',
                           'User-Agent': 'Compose-University/1.0', **(headers or {})}
        body = None
        if data is not None:
            body = urlencode(data).encode()
            request_headers['Content-Type'] = 'application/x-www-form-urlencoded'
        if json_data is not None:
            body = json.dumps(json_data).encode()
            request_headers['Content-Type'] = 'application/json'
        started = time.monotonic()
        response = pool.urlopen(method, target.path + ('?' + target.query if target.query else ''),
            body=body, headers=request_headers, redirect=False, retries=False, preload_content=False)
        if 300 <= response.status < 400 and response.status != 304:
            raise MoodleError('This university address redirects. Copy the final calendar link from your campus portal.')
        if int(response.headers.get('Content-Length', '0')) > MAX_BYTES:
            raise MoodleError('The university response is too large. Choose a smaller calendar range.')
        chunks, size = [], 0
        while True:
            chunk = response.read(65536, decode_content=True)
            if not chunk:
                break
            size += len(chunk)
            if size > MAX_BYTES or time.monotonic() - started > 25:
                raise MoodleError('The university response exceeded the download limit. Try a smaller calendar range.')
            chunks.append(chunk)
        return Response(response.status, dict(response.headers), b''.join(chunks))
    except MoodleError:
        raise
    except (OSError, ValueError, urllib3.exceptions.HTTPError):
        # Never propagate an exception containing a private feed URL or credential.
        raise MoodleError('Could not read the university service. Check the connection and try again.', 502) from None
    finally:
        if response is not None:
            response.close()
        if pool is not None:
            pool.close()
        _slots.release()
