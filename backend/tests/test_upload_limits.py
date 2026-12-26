import io
import json
import unittest

from sqlalchemy import func, select

import test_messaging as fixtures
from app.extensions import db
from app.models import Resource, ResourceChunk, ResourceFile, RoomMessage
from app.models.messaging import MessageAttachment, MessageAttachmentChunk
from app.upload_validation import validate_upload


LIMIT = 25 * 1024 * 1024


class UploadLimitsTest(unittest.TestCase):
    setUp = fixtures.MessagingTest.setUp
    tearDown = fixtures.MessagingTest.tearDown
    sign_in = fixtures.MessagingTest.sign_in
    headers = fixtures.MessagingTest.headers
    write = fixtures.MessagingTest.write
    settings = fixtures.MessagingTest.settings

    def upload_file(self, target, content):
        fields = {'file': (io.BytesIO(content), 'handout.pdf')}
        if target == 'chat':
            url = self.root + '/upload'
            fields['body'] = 'Lecture handout'
        else:
            url = self.base + '/resources'
            fields['metadata'] = json.dumps({'kind': 'file', 'title': 'Lecture handout'})
        response = self.client.post(url, data=fields, headers=self.headers())
        # Werkzeug spools large multipart test requests to temporary files.
        response.request.input_stream.close()
        return response

    def test_maximum_size_round_trip_in_both_locations(self):
        # Vary each block to catch missing or out-of-order rows on download.
        content = bytearray(bytes(range(256)) * (LIMIT // 256))
        content[:8] = b'%PDF-1.4'
        for i in range(50):
            content[(i + 1) * 512 * 1024 - 1] = i
        for target, model in [('chat', MessageAttachmentChunk), ('library', ResourceChunk)]:
            with self.subTest(target=target):
                self.sign_in(1)
                result = self.upload_file(target, content)
                self.assertEqual(result.status_code, 201, result.json)
                item = result.json['attachment'] if target == 'chat' else result.json
                self.assertEqual(item['size'], LIMIT)
                db.session.remove()
                stats = db.session.execute(select(func.count(), func.max(func.length(model.data)))).one()
                self.assertEqual(tuple(stats), (50, 512 * 1024))
                self.sign_in(2)
                url = (f'{self.root}/files/{item["id"]}' if target == 'chat'
                       else f'{self.base}/resources/{item["id"]}/file')
                with self.client.get(url) as download:
                    self.assertEqual(download.status_code, 200)
                    self.assertEqual(download.content_length, LIMIT)
                    self.assertTrue(download.data == content)

    def test_oversized_uploads_create_no_records(self):
        for excess in (1, 65537):
            content = b'%PDF' + b'x' * (LIMIT + excess - 4)
            for target in ('chat', 'library'):
                with self.subTest(target=target, excess=excess):
                    result = self.upload_file(target, content)
                    self.assertEqual(result.status_code, 413)
                    self.assertIn('25 MB', result.json['error'])
        for model in (RoomMessage, MessageAttachment, MessageAttachmentChunk, Resource, ResourceFile, ResourceChunk):
            self.assertEqual(db.session.scalar(select(func.count()).select_from(model)), 0)

    def test_room_limit_is_shared_and_can_be_lower_than_file_limit(self):
        self.assertEqual(self.settings(uploadLimitMb=1).status_code, 200)
        self.assertEqual(self.upload_file('chat', b'%PDF' + b'x' * (1024 * 1024 - 4)).status_code, 201)
        for target in ('library', 'chat'):
            self.assertEqual(self.upload_file(target, b'%PDF2').status_code, 413)
        self.assertEqual(db.session.scalar(select(func.count()).select_from(ResourceFile)), 0)


class UploadValidationTest(unittest.TestCase):
    def test_text_decoding_across_blocks_and_control_character_rejection(self):
        prefix = b'x' * (65536 - 1)
        for text in (prefix + '€'.encode(), prefix + b'\x96', ('x' * 32766 + '😀').encode('utf-16')):
            stream = io.BytesIO(text)
            self.assertEqual(validate_upload(stream, 'txt'), len(text))
            self.assertEqual(stream.tell(), 0)
        with self.assertRaises(ValueError):
            validate_upload(io.BytesIO(prefix + b'!\x00'), 'csv')
