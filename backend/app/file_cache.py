"""Short-lived, per-worker cache of immutable uploads. Never cache access decisions."""
from collections import OrderedDict
from tempfile import SpooledTemporaryFile
from threading import Lock
from time import monotonic
from weakref import WeakValueDictionary, finalize

from flask import current_app

from .extensions import db


class _Snapshot:
    """Share one private spool, even if it is evicted during an active download."""

    def __init__(self):
        self.file = SpooledTemporaryFile(max_size=64 * 1024, mode='w+b')
        finalize(self, self.file.close)
        self.lock = Lock()


class _Reader:
    """Each WSGI response has an independent offset and lifetime."""

    def __init__(self, snapshot):
        self.snapshot = snapshot
        self.offset = 0

    def read(self, size=-1):
        with self.snapshot.lock:
            stream = self.snapshot.file
            stream.seek(self.offset)
            data = stream.read(size)
            self.offset += len(data)
            return data

    def close(self):
        self.snapshot = None


class FileCache:
    def __init__(self, capacity=128 * 1024 * 1024, max_entries=128, ttl=1800):
        self.capacity = capacity
        self.max_entries = max_entries
        self.ttl = ttl
        self.entries = OrderedDict()
        self.used = 0
        self.lock = Lock()
        self.fills = WeakValueDictionary()

    def _get(self, key):
        now = monotonic()
        # Also release expired files that will never be requested again.
        for old in [k for k, entry in self.entries.items() if entry[0] <= now]:
            self.used -= self.entries.pop(old)[1]
        entry = self.entries.get(key)
        if entry is None:
            return None
        self.entries.move_to_end(key)
        return entry[2]

    def open(self, key, size, load, *, full_key=None):
        # Serialize misses only for the same file. No global lock during SQL or streaming.
        with self.lock:
            fill = self.fills.setdefault(key, Lock())
        with fill:
            with self.lock:
                snapshot = self._get(full_key) if full_key else None
                if snapshot is None:
                    snapshot = self._get(key)
            if snapshot is None:
                snapshot = _Snapshot()
                load(snapshot.file)
                if snapshot.file.tell() != size:
                    return None
                snapshot.file.flush()
                if 0 < size <= self.capacity and self.max_entries > 0:
                    with self.lock:
                        while self.used + size > self.capacity or len(self.entries) >= self.max_entries:
                            _, (_, removed, _) = self.entries.popitem(last=False)
                            self.used -= removed
                        self.entries[key] = (monotonic() + self.ttl, size, snapshot)
                        self.used += size
            return _Reader(snapshot)


def open_upload(key, size, query, incomplete, *, legacy=False):
    """Call only after validating the current user, room, status and file version."""
    def load(stream):
        chunks = db.session.scalars(query.execution_options(yield_per=1))
        try:
            for chunk in chunks:
                stream.write(chunk)
        finally:
            chunks.close()
        if stream.tell() != size and not (legacy and stream.tell() == 0):
            raise incomplete

    return current_app.extensions['upload_cache'].open(key, size, load)
