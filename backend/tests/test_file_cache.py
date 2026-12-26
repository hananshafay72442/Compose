"""Exercise real file routes and count chunk reads without contacting TiDB."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from io import BytesIO
import json
from threading import Barrier
from unittest import TestCase
from unittest.mock import patch

from sqlalchemy import event

from app.extensions import db
from app.file_cache import FileCache
from app.models import ResourceChunk, RoomMember
from app.rooms.library import CODE_PREVIEW_BYTES
import test_messaging as fixtures


class CacheTest(TestCase):
    def test_parallel_downloads_share_one_load_and_have_independent_offsets(self):
        cache = FileCache()
        data = bytes(range(256)) * 4096
        loads = []
        start = Barrier(8)

        def fill(stream):
            loads.append(1)
            stream.write(data)

        def download(i):
            start.wait()
            reader = cache.open('file', len(data), fill)
            try:
                return reader.read(i) + reader.read()
            finally:
                reader.close()

        with ThreadPoolExecutor(max_workers=8) as pool:
            self.assertEqual(list(pool.map(download, range(8))), [data] * 8)
        self.assertEqual(len(loads), 1)

    def test_limits_expiry_and_in_flight_response(self):
        cache = FileCache(capacity=6, max_entries=2, ttl=10)
        with patch('app.file_cache.monotonic', return_value=10) as clock:
            reader = cache.open('a', 4, lambda f: f.write(b'abcd'))
            self.assertEqual(reader.read(1), b'a')
            cache.open('b', 3, lambda f: f.write(b'123')).close()
            self.assertEqual(cache.used, 3)
            self.assertEqual(reader.read(), b'bcd')
            reader.close()
            cache.open('c', 1, lambda f: f.write(b'x')).close()
            cache.open('d', 1, lambda f: f.write(b'y')).close()
            self.assertEqual(cache.used, 2)
            clock.return_value = 21
            self.assertEqual(cache.open('d', 1, lambda f: f.write(b'z')).read(), b'z')
            self.assertEqual(cache.used, 1)
            self.assertEqual(cache.open('big', 7, lambda f: f.write(b'abcdefg')).read(), b'abcdefg')
            self.assertEqual(cache.used, 1)


@contextmanager
def chunk_queries():
    reads = []

    def track(conn, cursor, sql, params, context, many):
        if 'FROM resource_chunks' in sql or 'FROM message_attachment_chunks' in sql:
            reads.append(sql)

    event.listen(db.engine, 'before_cursor_execute', track)
    try:
        yield reads
    finally:
        event.remove(db.engine, 'before_cursor_execute', track)


class FileRouteTest(TestCase):
    setUp = fixtures.MessagingTest.setUp
    tearDown = fixtures.MessagingTest.tearDown
    sign_in = fixtures.MessagingTest.sign_in
    headers = fixtures.MessagingTest.headers
    write = fixtures.MessagingTest.write
    upload = fixtures.MessagingTest.upload

    def library_upload(self, content, name='notes.pdf'):
        response = self.client.post(self.base + '/resources', headers=self.headers(), data={
            'metadata': json.dumps({'kind': 'file', 'title': name}),
            'file': (BytesIO(content), name),
        })
        self.assertEqual(response.status_code, 201, response.json)
        return response.json

    def test_download_and_preview_check_membership_before_reusing_file(self):
        content = b'%PDF' + b'x' * (1024 * 1024)
        row = self.library_upload(content)
        attachment = self.upload('chat.pdf', b'%PDFchat').json['attachment']
        chat = f"{self.root}/files/{attachment['id']}"
        with chunk_queries() as reads:
            for url, expected in [(row['previewUrl'], content), (chat, b'%PDFchat')]:
                with self.client.get(url) as response:
                    self.assertEqual(response.data, expected)
            self.assertEqual(len(reads), 2)
            self.sign_in(2)
            for url, expected in [(row['downloadUrl'], content), (chat, b'%PDFchat')]:
                with self.client.get(url) as response:
                    self.assertEqual(response.data, expected)
                    self.assertTrue(response.cache_control.no_store)
                    self.assertIn('attachment', response.headers['Content-Disposition'])
            db.session.delete(db.session.get(RoomMember, (self.room_id, 2)))
            db.session.commit()
            db.session.remove()
            for url in [row['previewUrl'], chat]:
                self.assertEqual(self.client.get(url).status_code, 404)
            self.sign_in(None)
            for url in [row['downloadUrl'], chat]:
                self.assertEqual(self.client.get(url).status_code, 401)
            self.assertEqual(len(reads), 2)

    def test_short_read_is_not_cached(self):
        row = self.library_upload(b'%PDFtest')
        chunk = db.session.query(ResourceChunk).one()
        chunk.data = b'%PDF'
        db.session.commit()
        self.assertEqual(self.client.get(row['downloadUrl']).status_code, 503)
        chunk.data = b'%PDFtest'
        db.session.commit()
        with self.client.get(row['previewUrl']) as response:
            self.assertEqual(response.data, b'%PDFtest')

    def test_preview_is_bounded_and_never_replaces_the_complete_revision(self):
        content = b'x' * (1024 * 1024)
        row = self.library_upload(content, 'example.py')
        with chunk_queries() as reads:
            for _ in range(2):
                preview = self.client.get(row['codePreviewUrl']).json
                self.assertEqual(preview['source'], 'x' * CODE_PREVIEW_BYTES)
                self.assertTrue(preview['truncated'])
            self.assertEqual(len(reads), 1)
            self.assertIn('substr(', reads[0].lower())
            with self.client.get(row['downloadUrl']) as response:
                self.assertEqual(response.data, content)
            edit = self.client.get(row['codePreviewUrl'] + '&edit=1').json
            self.assertEqual(edit['source'], content.decode())
            self.sign_in(2)
            self.assertEqual(self.client.get(row['codePreviewUrl'] + '&edit=1').status_code, 403)
            self.assertEqual(len(reads), 2)
