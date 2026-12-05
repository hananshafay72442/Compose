import io
import json
import sqlite3
import unittest
from pathlib import Path
from sqlalchemy import create_engine, text
from tools.verify_restored_database import verify
import test_messaging as fixtures


class RestoreIntegrityTest(unittest.TestCase):
    setUp = fixtures.MessagingTest.setUp
    tearDown = fixtures.MessagingTest.tearDown
    sign_in = fixtures.MessagingTest.sign_in
    headers = fixtures.MessagingTest.headers
    write = fixtures.MessagingTest.write
    upload = fixtures.MessagingTest.upload

    def test_isolated_database_copy_contains_documents_and_durable_file_chunks(self):
        from app.extensions import db
        created = self.client.post(self.base + '/resources',
            data={'metadata': json.dumps({'kind': 'file', 'title': 'Restore sample'}),
                  'file': (io.BytesIO(b'recovery sample'), 'notes.txt')},
            headers=self.headers(), content_type='multipart/form-data')
        self.assertEqual(created.status_code, 201, created.json)
        chat = self.upload(content=b'chat recovery')
        self.assertEqual(chat.status_code, 201, chat.json)
        document = self.write(self.base + '/documents', {'title': 'Restore document'})
        self.assertEqual(document.status_code, 201, document.json)
        db.session.remove()
        source = Path(self.temp.name) / 'chat.db'
        target = Path(self.temp.name) / 'restored.db'
        with sqlite3.connect(source) as original, sqlite3.connect(target) as restored:
            original.backup(restored)
        engine = create_engine('sqlite:///' + str(target))
        try:
            with engine.connect() as connection:
                report = verify(connection)
                self.assertTrue(report['ok'], report)
                self.assertEqual(report['counts']['room_documents'], 1)
                self.assertEqual(report['counts']['resource_files'], 1)
                self.assertEqual(report['counts']['message_attachments'], 1)
                self.assertEqual(connection.execute(text('SELECT data FROM resource_chunks')).scalar_one(), b'recovery sample')
                self.assertEqual(connection.execute(text('SELECT data FROM message_attachment_chunks')).scalar_one(), b'chat recovery')
            with engine.begin() as connection:
                connection.execute(text('DELETE FROM resource_chunks'))
            with engine.connect() as connection:
                report = verify(connection)
                self.assertFalse(report['ok'])
                self.assertEqual(report['issues']['resource_files_missing_chunks'], 1)
        finally:
            engine.dispose()
