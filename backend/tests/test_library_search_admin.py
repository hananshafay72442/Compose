import io
import json
import unittest
from uuid import uuid4
import test_messaging as fixtures
from app.rooms.library import CODE_PREVIEW_BYTES

class LibrarySearchAdminTest(unittest.TestCase):
    setUp=fixtures.MessagingTest.setUp
    tearDown=fixtures.MessagingTest.tearDown
    sign_in=fixtures.MessagingTest.sign_in
    headers=fixtures.MessagingTest.headers
    write=fixtures.MessagingTest.write
    settings=fixtures.MessagingTest.settings

    def test_pdf_preview_is_inline_and_respects_file_access(self):
        self.settings(requireUploadApproval=True)
        self.sign_in(2)
        content = b'%PDF-1.7\n%%EOF'
        upload = self.client.post(self.base + '/resources', data={
            'metadata': json.dumps({'kind': 'file', 'title': 'Lecture notes'}),
            'file': (io.BytesIO(content), 'Lecture 2.PDF'),
        }, headers=self.headers(), content_type='multipart/form-data')
        self.assertEqual(upload.status_code, 201, upload.json)
        row = upload.json
        preview = row['previewUrl']
        self.assertTrue(preview)
        for url, disposition in [(preview, 'inline'), (row['downloadUrl'], 'attachment')]:
            with self.client.get(url) as response:
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.data, content)
                self.assertEqual(response.mimetype, 'application/pdf')
                self.assertEqual(response.headers['Content-Disposition'].split(';')[0], disposition)
                self.assertTrue(response.cache_control.no_store)
                self.assertEqual(response.headers['X-Content-Type-Options'], 'nosniff')
        self.sign_in(3)
        self.assertEqual(self.client.get(preview).status_code, 404)
        self.sign_in(4)
        review = self.write(f"{self.base}/resources/{row['id']}/review",
                            {'decision': 'reject', 'reason': 'Wrong file'}, 'PATCH')
        self.assertEqual(review.status_code, 200)
        self.assertIsNone(review.json['previewUrl'])
        self.assertIsNone(review.json['downloadUrl'])
        self.assertEqual(self.client.get(preview).status_code, 404)

    def test_source_code_files_are_downloaded_as_plain_text(self):
        def upload(name, content):
            return self.client.post(self.base + '/resources', data={
                'metadata': json.dumps({'kind': 'file', 'title': name}),
                'file': (io.BytesIO(content), name),
            }, headers=self.headers(), content_type='multipart/form-data')

        self.settings(requireUploadApproval=True)
        self.sign_in(2)
        for name, content in [('Main Program.CPP', b'int main() {}'), ('script.py', b'print("hello")'), ('app.js', b'let x = 1;')]:
            with self.subTest(name=name):
                response = upload(name, content)
                self.assertEqual(response.status_code, 201, response.json)
                row = response.json
                self.assertEqual(row['title'], name)
                self.assertEqual(row['status'], 'pending')
                self.assertIsNone(row['previewUrl'])
                with self.client.get(row['codePreviewUrl']) as preview:
                    self.assertEqual(preview.status_code, 200)
                    self.assertEqual(preview.json, {'source': content.decode(), 'extension': name.rsplit('.', 1)[-1].lower(),
                                                    'truncated': False, 'canEdit': False, 'revision': None,
                                                    'editedBy': None, 'editedAt': None, 'changes': []})
                    self.assertTrue(preview.cache_control.no_store)
                    self.assertEqual(preview.headers['X-Content-Type-Options'], 'nosniff')
                with self.client.get(row['downloadUrl']) as download:
                    self.assertEqual(download.data, content)
                    self.assertEqual(download.mimetype, 'text/plain')
                    self.assertEqual(download.headers['Content-Disposition'].split(';')[0], 'attachment')

        self.assertEqual(upload('binary.js', b'\x00\x01\x02').status_code, 400)
        self.assertEqual(upload('binary.exe', b'MZ').status_code, 400)
        self.sign_in(4)
        row = upload('other.py', b'print(1)').json
        self.sign_in(3)
        self.assertEqual(self.client.get(row['codePreviewUrl']).status_code, 404)

    def test_large_code_preview_stops_at_a_complete_character(self):
        prefix = b'a' * (CODE_PREVIEW_BYTES - 1)
        response = self.client.post(self.base + '/resources', data={
            'metadata': json.dumps({'kind': 'file', 'title': 'large.py'}),
            'file': (io.BytesIO(prefix + 'é after the preview'.encode()), 'large.py'),
        }, headers=self.headers(), content_type='multipart/form-data')
        self.assertEqual(response.status_code, 201, response.json)
        preview = self.client.get(response.json['codePreviewUrl'])
        self.assertEqual(preview.status_code, 200)
        self.assertEqual(preview.json['source'], prefix.decode())
        self.assertTrue(preview.json['truncated'])
        full = self.client.get(response.json['codePreviewUrl'] + '&edit=1')
        self.assertEqual(full.json['source'], prefix.decode() + 'é after the preview')
        self.assertFalse(full.json['truncated'])
        self.sign_in(2)
        self.assertEqual(self.client.get(response.json['codePreviewUrl'] + '&edit=1').status_code, 403)

    def test_code_edits_are_attributed_and_keep_other_copies_intact(self):
        self.sign_in(2)
        original = b'# caf\xe9\r\nprint(1)\r\n'
        uploaded = self.client.post(self.base + '/resources', data={
            'metadata': json.dumps({'kind': 'file', 'title': 'example.py'}),
            'file': (io.BytesIO(original), 'example.py'),
        }, headers=self.headers(), content_type='multipart/form-data')
        self.assertEqual(uploaded.status_code, 201, uploaded.json)
        resource = uploaded.json
        copied = self.write(self.base + '/library/operations', {
            'action': 'copy', 'items': [{'kind': 'resource', 'id': resource['id']}],
            'requestId': str(uuid4()), 'destinationId': None,
        })
        self.assertEqual(copied.status_code, 200, copied.json)
        copy_url = f"{self.base}/resources/{copied.json['items'][0]['id']}/file"

        def save(revision, code):
            return self.client.post(resource['downloadUrl'] + '/code', data={
                'metadata': json.dumps({'revision': revision}),
                'file': (io.BytesIO(code.encode()), 'example.py'),
            }, headers=self.headers(), content_type='multipart/form-data')

        self.assertEqual(save(1, 'print(2)').status_code, 403)
        self.sign_in(4)
        preview = self.client.get(resource['codePreviewUrl']).json
        self.assertTrue(preview['canEdit'])
        revised = save(preview['revision'], '# café\nprint(2)\n')
        self.assertEqual(revised.status_code, 200, revised.json)
        self.assertEqual(revised.json['editedBy'], 'Admin')
        self.assertTrue(revised.json['editedAt'])
        self.assertEqual(revised.json['changes'], [{'line': 2, 'added': 1, 'removed': 1}])
        self.assertEqual(save(preview['revision'], 'print(3)').status_code, 409)
        with self.client.get(resource['downloadUrl']) as download:
            self.assertEqual(download.data, b'# caf\xe9\r\nprint(2)\r\n')
        with self.client.get(copy_url) as download:
            self.assertEqual(download.data, original)

        self.sign_in(2)
        viewed = self.client.get(resource['codePreviewUrl']).json
        self.assertEqual(viewed['editedBy'], 'Admin')
        self.assertEqual(viewed['changes'], revised.json['changes'])
        self.assertFalse(viewed['canEdit'])
        detail = self.client.get(f"{self.base}/resources/{resource['id']}").json
        self.assertNotIn('editedBy', detail)
        self.assertNotIn('changes', detail)
        self.assertEqual(detail['author'], 'Member')


    def test_library_approval_search_and_file_privacy(self):
        self.settings(requireUploadApproval=True)
        self.sign_in(2)
        folder=self.write(self.base+'/resource-folders',{'name':'Algorithms'}).json
        fields={'kind':'file','title':'Private draft','folderId':folder['id'],'tags':['graphs'],'version':'2'}
        created=self.client.post(self.base+'/resources',data={'metadata':json.dumps(fields),'file':(io.BytesIO(b'private'),'notes.txt')},headers=self.headers(),content_type='multipart/form-data')
        self.assertEqual(created.status_code,201,created.json)
        row=created.json
        self.assertEqual(row['status'],'pending')
        self.assertIsNone(row['previewUrl'])
        self.assertIsNone(row['codePreviewUrl'])
        self.assertEqual(self.client.get(row['downloadUrl'] + '?preview=code').status_code, 404)
        self.assertEqual(self.client.get(row['downloadUrl'] + '?preview=1').status_code, 404)
        self.assertEqual(self.client.get(row['downloadUrl']).data,b'private')
        self.sign_in(3)
        self.assertEqual(self.client.get(row['downloadUrl']).status_code,404)
        self.assertEqual(self.client.get(self.base+'/search?q=draft').status_code,404)
        self.sign_in(4)
        self.assertEqual(self.write(self.base+'/resources/'+str(row['id'])+'/review',{'decision':'approve','reason':'Reviewed'},'PATCH').status_code,200)
        self.sign_in(2)
        results=self.client.get(self.base+'/search?kind=resource&q=draft&topic=Algorithms').json['items']
        self.assertEqual([item['id'] for item in results],[row['id']])
        self.assertTrue(self.write(self.base+'/resources/'+str(row['id'])+'/bookmark',{'bookmarked':True},'PUT').json['bookmarked'])
        self.assertTrue(self.client.get(self.base+'/activity').json['items'])

    def test_moderation_is_room_scoped(self):
        self.assertEqual(self.client.get(self.base+'/administration').status_code,200)
        self.sign_in(4)
        self.assertEqual(self.client.get(self.base+'/administration').status_code,200)
        self.sign_in(2)
        self.assertEqual(self.client.get(self.base+'/administration').status_code,403)
        self.sign_in(3)
        self.assertEqual(self.client.get(self.base+'/administration').status_code,404)
        self.assertEqual(self.client.get(self.base+'/resources').status_code,404)
        routes = [rule.rule for rule in self.app.url_map.iter_rules()]
        self.assertFalse(any(rule.startswith('/api/platform-admin') for rule in routes))
