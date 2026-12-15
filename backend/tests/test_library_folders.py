import unittest
from flask_migrate import downgrade, upgrade
from sqlalchemy import select, text
from app.extensions import db
from app.models import Resource, ResourceFolder
import test_messaging as fixtures


class LibraryFoldersTest(unittest.TestCase):
    setUp = fixtures.MessagingTest.setUp
    tearDown = fixtures.MessagingTest.tearDown
    sign_in = fixtures.MessagingTest.sign_in
    headers = fixtures.MessagingTest.headers
    write = fixtures.MessagingTest.write
    settings = fixtures.MessagingTest.settings

    def folder(self, name, parent=None, base=None):
        return self.write((base or self.base) + '/resource-folders', {'name': name, 'parentId': parent})

    def resource(self, title, folder=None, **extra):
        response = self.write(self.base + '/resources', {'title': title, 'kind': 'note', 'content': 'Study notes', 'folderId': folder, **extra})
        self.assertEqual(response.status_code, 201, response.json)
        return response.json

    def listing(self, **params):
        response = self.client.get(self.base + '/resources', query_string=params)
        self.assertEqual(response.status_code, 200, response.json)
        return response.json

    def test_nested_folders_and_duplicate_names_are_scoped_to_siblings(self):
        first = self.folder('Coursework').json['id']
        second = self.folder('Projects').json['id']
        child = self.folder('Notes', first).json['id']
        nested = self.folder('Week 1', child)
        self.assertEqual(nested.status_code, 201, nested.json)
        self.assertEqual(nested.json['parentId'], child)
        self.assertEqual(self.folder('Notes', second).status_code, 201)
        self.assertEqual(self.folder(' Notes ', first).status_code, 409)
        self.assertEqual(self.folder('notes', first).status_code, 409)
        self.assertEqual(self.folder('Coursework').status_code, 409)
        self.assertEqual({f['id']: f['parentId'] for f in self.listing()['folders']}[child], first)
        self.resource('Nested note', nested.json['id'])
        self.assertEqual(self.listing(folder=child)['resources'], [])
        self.assertEqual(self.listing(folder=nested.json['id'])['resources'][0]['title'], 'Nested note')

    def test_search_reaches_beyond_first_page_and_matches_file_tags_and_content(self):
        parent = self.folder('Coursework').json['id']
        child = self.folder('Notes', parent).json['id']
        target = self.resource('Older lecture', child, content='Binary search trees', tags=['revision'])
        for number in range(53):
            db.session.add(Resource(room_id=self.room_id, author_id=1, title=f'Recent {number}', kind='note', content='Other', tags=[]))
        db.session.commit()
        self.assertNotIn(target['id'], [row['id'] for row in self.listing(sort='newest')['resources']])
        for term in ('lecture', 'trees', 'revision'):
            result = self.listing(q=term)
            self.assertEqual([row['id'] for row in result['resources']], [target['id']])
            self.assertEqual(result['total'], 1)
        row = db.session.get(Resource, target['id']); row.file_name = 'lecture-handout.pdf'; db.session.commit()
        self.assertEqual(self.listing(q='handout')['resources'][0]['id'], target['id'])
        self.assertEqual(self.listing(q='100%')['resources'], [])
        self.resource('100% complete')
        self.assertEqual(self.listing(q='100%')['total'], 1)
        self.assertEqual(self.listing(folder='root')['total'], 54)
        self.assertEqual(self.listing(folder=child)['total'], 1)
        first = self.listing(folder='root')
        second = self.listing(folder='root', offset=first['nextOffset'])
        combined = [row['id'] for row in first['resources'] + second['resources']]
        self.assertEqual(len(combined), 54)
        self.assertEqual(len(set(combined)), 54)
        self.assertIsNone(second['nextOffset'])

    def test_default_name_order_compares_every_number_before_pagination(self):
        self.folder('Week 10')
        self.folder('Week 2')
        titles = ['2.pdf', '10.pdf', 'Chapter 2 part 3', 'chapter 2 part 12', 'Chapter 10 part 1']
        titles.extend(f'Lecture {number}.pdf' for number in range(1, 54))
        for title in reversed(titles):
            db.session.add(Resource(room_id=self.room_id, author_id=1, title=title, kind='note', content='Study notes'))
        db.session.commit()
        pinned = self.resource('Z syllabus', pinned=True)
        first = self.listing()
        self.assertEqual([folder['name'] for folder in first['folders']], ['Week 2', 'Week 10'])
        self.assertEqual(first['resources'][0]['id'], pinned['id'])
        self.assertEqual(first['nextOffset'], 50)
        second = self.listing(sort='name', offset=first['nextOffset'])
        self.assertEqual([row['title'] for row in first['resources'][1:] + second['resources']], titles)
        self.assertIsNone(second['nextOffset'])

        renamed = first['resources'][2]['id']
        self.assertEqual(self.write(f'{self.base}/resources/{renamed}', {'title': '1.pdf'}, 'PATCH').status_code, 200)
        self.assertEqual(self.listing()['resources'][1]['id'], renamed)

    def test_filters_sort_pagination_bookmarks_and_counts(self):
        folder = self.folder('Notes').json['id']
        zulu = self.resource('Zulu', folder)
        alpha = self.resource('Alpha', folder)
        link = self.resource('Reference', folder, kind='link', content='https://example.com')
        self.assertEqual([r['id'] for r in self.listing(folder=folder, sort='name')['resources']], [alpha['id'], link['id'], zulu['id']])
        self.assertEqual([r['id'] for r in self.listing(folder=folder, sort='oldest')['resources']], [zulu['id'], alpha['id'], link['id']])
        self.assertEqual(self.listing(kind='link')['total'], 1)
        self.write(self.base + f'/resources/{alpha["id"]}/bookmark', {'bookmarked': True}, 'PUT')
        self.assertEqual(self.listing(status='saved')['resources'][0]['id'], alpha['id'])
        self.assertEqual(self.listing()['folders'][0]['resourceCount'], 3)
        self.settings(requireUploadApproval=True)
        self.sign_in(2)
        pending = self.resource('Private pending', folder)
        self.assertEqual(self.listing(status='pending')['total'], 1)
        self.assertEqual(self.listing()['folders'][0]['resourceCount'], 4)
        self.sign_in(4)
        self.assertEqual(self.listing(status='pending')['total'], 1)
        self.sign_in(1)
        self.write(self.base + '/members/4', {'role': 'member'}, 'PATCH')
        self.sign_in(4)
        self.assertEqual(self.listing(q='Private')['total'], 0)
        self.assertEqual(self.listing(status='saved')['total'], 0)
        self.assertEqual(self.listing()['folders'][0]['resourceCount'], 3)
        self.assertEqual(self.client.get(self.base + f'/resources/{pending["id"]}').status_code, 404)

    def test_parent_and_filter_validation_and_room_access(self):
        folder = self.folder('Private').json['id']
        other = self.write('/api/room', {'roomName': 'Other'}).json['token']
        other_base = '/api/room/' + other
        self.assertEqual(self.folder('Invalid', folder, other_base).status_code, 404)
        for value in (True, '1', 0, -1, 2**40):
            self.assertEqual(self.folder('Invalid', value).status_code, 400)
        for params in ({'kind': 'bad'}, {'status': 'bad'}, {'sort': 'bad'}, {'folder': 'bad'}, {'offset': -1}, {'q': 'x'*201}):
            self.assertEqual(self.client.get(self.base + '/resources', query_string=params).status_code, 400, params)
        self.assertEqual(self.client.get(other_base + '/resources', query_string={'folder': folder}).status_code, 404)
        self.sign_in(3)
        self.assertEqual(self.folder('No access', folder).status_code, 404)
        self.assertEqual(self.client.get(self.base + '/resources?q=private').status_code, 404)
        self.sign_in(1)
        self.write(self.base + '/administration/archive', {'archived': True, 'reason': 'Finished'}, 'PUT')
        self.assertEqual(self.folder('Archived', folder).status_code, 403)
        self.assertEqual(self.listing()['folders'][0]['id'], folder)

    def test_existing_root_folders_and_resources_survive_migration(self):
        db.session.remove()
        downgrade(directory=self.migrations, revision='c04a72bd3159')
        db.session.execute(text("INSERT INTO resource_folders (room_id,name,description) VALUES (:room,'Existing','Keep me')"), {'room': self.room_id})
        ident = db.session.scalar(text("SELECT id FROM resource_folders WHERE name='Existing'"))
        db.session.execute(text("INSERT INTO room_resources (room_id,author_id,folder_id,title,description,kind,content,tags,version,pinned,status,size_bytes,created_at,updated_at) VALUES (:room,1,:folder,'Existing note','','note','Keep this resource','[]','1',0,'published',0,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)"), {'room': self.room_id, 'folder': ident})
        db.session.commit()
        upgrade(directory=self.migrations)
        self.assertEqual(db.session.scalar(select(Resource).where(Resource.title == 'Existing note')).folder_id, ident)
        self.resource('Another note', ident)
        self.assertEqual([row['title'] for row in self.listing(folder=ident)['resources']], ['Another note', 'Existing note'])
        old = db.session.scalar(select(ResourceFolder).where(ResourceFolder.name == 'Existing'))
        self.assertIsNone(old.parent_id)
        self.assertEqual(old.description, 'Keep me')
        response = self.folder('Child', old.id)
        self.assertEqual(response.status_code, 201, response.json)
