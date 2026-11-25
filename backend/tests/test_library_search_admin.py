import io
import json
import unittest
import test_messaging as fixtures

class LibrarySearchAdminTest(unittest.TestCase):
    setUp=fixtures.MessagingTest.setUp
    tearDown=fixtures.MessagingTest.tearDown
    sign_in=fixtures.MessagingTest.sign_in
    headers=fixtures.MessagingTest.headers
    write=fixtures.MessagingTest.write
    settings=fixtures.MessagingTest.settings

    def test_library_approval_search_and_file_privacy(self):
        self.settings(requireUploadApproval=True)
        self.sign_in(2)
        folder=self.write(self.base+'/resource-folders',{'name':'Algorithms'}).json
        fields={'kind':'file','title':'Private draft','folderId':folder['id'],'tags':['graphs'],'version':'2'}
        created=self.client.post(self.base+'/resources',data={'metadata':json.dumps(fields),'file':(io.BytesIO(b'private'),'notes.txt')},headers=self.headers(),content_type='multipart/form-data')
        self.assertEqual(created.status_code,201,created.json)
        row=created.json
        self.assertEqual(row['status'],'pending')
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
