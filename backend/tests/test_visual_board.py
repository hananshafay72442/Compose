from datetime import datetime, timedelta, timezone
import unittest

from flask_migrate import downgrade, upgrade
from sqlalchemy import inspect

import test_messaging as fixtures
from app.extensions import db, socketio
from app.models import VisualComment


class VisualBoardTest(unittest.TestCase):
    tearDown = fixtures.MessagingTest.tearDown
    sign_in = fixtures.MessagingTest.sign_in
    headers = fixtures.MessagingTest.headers
    write = fixtures.MessagingTest.write
    upload = fixtures.MessagingTest.upload
    settings = fixtures.MessagingTest.settings
    send = fixtures.MessagingTest.send

    def setUp(self):
        fixtures.MessagingTest.setUp(self)
        self.board = f'/api/rooms/{self.room_id}/visual-board'

    def pin(self, kind='note', **data):
        return self.write(self.board, {
            'kind': kind, 'lane': 'ideas', 'color': 'lavender', 'title': 'Remember this', **data,
        })

    def pins(self):
        return self.client.get(self.board).json['pins']

    def test_reordering_persists_and_visual_board_has_own_socket_updates(self):
        self.settings(whiteboardEnabled=False)
        socket = socketio.test_client(self.app, flask_test_client=self.client,
                                      auth={'csrfToken': self.headers()['X-CSRFToken']})
        self.addCleanup(socket.disconnect)
        self.assertTrue(socket.emit('room:join', {'token': self.token}, callback=True)['ok'])
        first = self.pin().json['id']
        second = self.pin(lane='updates').json['id']
        moved = self.write(f'{self.board}/{second}', {'lane': 'ideas', 'beforeId': first}, 'PATCH')
        self.assertEqual(moved.status_code, 200)
        db.session.remove()
        self.assertEqual([(p['id'], p['lane']) for p in self.pins()], [(second, 'ideas'), (first, 'ideas')])
        self.assertTrue(any(event['name'] == 'room:changed' and event['args'][0]['area'] == 'visual-board'
                            for event in socket.get_received()))

    def test_canvas_positions_and_headings_persist_with_pin_permissions(self):
        heading = self.write(self.board, {
            'kind': 'heading', 'title': 'Launch', 'color': 'paper', 'x': -120, 'y': 35,
        })
        self.assertEqual(heading.status_code, 201)
        path = f'{self.board}/{heading.json["id"]}'
        self.assertEqual(self.write(path, {'x': 220, 'y': -80}, 'PATCH').status_code, 200)
        for invalid in ({'x': True, 'y': 1}, {'x': 8}, {'x': 100001, 'y': 0}):
            self.assertEqual(self.write(path, invalid, 'PATCH').status_code, 400)
        self.sign_in(2)
        self.assertEqual(self.write(path, {'x': 8, 'y': 8}, 'PATCH').status_code, 403)
        db.session.remove()
        pinned = self.pins()[0]
        self.assertEqual((pinned['kind'], pinned['title'], pinned['x'], pinned['y']),
                         ('heading', 'Launch', 220, -80))

    def test_threads_are_shared_and_follow_pin_lifecycle(self):
        first = self.pin().json['id']
        second = self.pin('heading').json['id']
        third = self.pin(title='Third').json['id']
        path = f'{self.board}/threads'
        self.sign_in(2)
        socket = socketio.test_client(self.app, flask_test_client=self.client,
                                      auth={'csrfToken': self.headers()['X-CSRFToken']})
        self.addCleanup(socket.disconnect)
        self.assertTrue(socket.emit('room:join', {'token': self.token}, callback=True)['ok'])
        socket.get_received()
        created = self.write(path, {'fromPinId': second, 'toPinId': first})
        self.assertEqual(created.status_code, 201, created.json)
        self.assertEqual(created.json['pinIds'], [first, second])
        self.assertTrue(created.json['canRemove'])
        self.assertTrue(any(event['name'] == 'room:changed' and event['args'][0]['area'] == 'visual-board'
                            for event in socket.get_received()))
        self.assertEqual(self.write(path, {'fromPinId': first, 'toPinId': second}).status_code, 409)
        self.assertEqual(self.write(path, {'fromPinId': first, 'toPinId': first}).status_code, 400)
        self.assertEqual(self.write(path, {'fromPinId': True, 'toPinId': second}).status_code, 400)
        self.assertEqual(self.write(path, {'fromPinId': first, 'toPinId': third}).status_code, 201)

        self.sign_in(1)
        self.assertEqual(self.write(f'{self.board}/{first}', {'x': 540, 'y': -90}, 'PATCH').status_code, 200)
        db.session.remove()
        self.assertEqual([thread['pinIds'] for thread in self.client.get(self.board).json['threads']],
                         [[first, second], [first, third]])
        self.sign_in(4)
        self.assertEqual(self.write(f'{path}/{created.json["id"]}', method='DELETE').status_code, 200)
        self.assertEqual(len(self.client.get(self.board).json['threads']), 1)
        self.assertEqual(self.write(f'{self.board}/{first}', method='DELETE').status_code, 200)
        self.assertEqual(self.client.get(self.board).json['threads'], [])

    def test_threads_require_room_membership_and_removal_permission(self):
        first = self.pin().json['id']
        second = self.pin().json['id']
        path = f'{self.board}/threads'
        body = {'fromPinId': first, 'toPinId': second}
        thread = self.write(path, body).json['id']
        self.sign_in(2)
        self.assertFalse(self.client.get(self.board).json['threads'][0]['canRemove'])
        self.assertEqual(self.write(f'{path}/{thread}', method='DELETE').status_code, 403)
        self.sign_in(3)
        self.assertEqual(self.write(path, body).status_code, 404)

        other = self.write('/api/room', {'roomName': 'Other room'}).json
        other_id = self.client.get('/api/room/' + other['token'] + '/workspace').json['room']['id']
        other_board = f'/api/rooms/{other_id}/visual-board'
        foreign = self.write(other_board, {'kind': 'note', 'title': 'Foreign pin', 'color': 'paper'}).json['id']
        self.assertEqual(self.write(other_board + '/threads', {'fromPinId': foreign, 'toPinId': first}).status_code, 404)
        self.assertEqual(self.write(f'{other_board}/threads/{thread}', method='DELETE').status_code, 404)

    def test_canvas_migration_preserves_legacy_pin_order_and_comments(self):
        first = self.pin(lane='updates', title='First').json['id']
        second = self.pin(lane='updates', title='Second').json['id']
        self.assertEqual(self.write(f'{self.board}/{first}/comments', {'body': 'Keep this'}).status_code, 201)
        downgrade(directory=self.migrations, revision='61ae0531d885')
        upgrade(directory=self.migrations)
        pins = self.pins()
        self.assertEqual([(pin['id'], pin['lane'], pin['position'], pin['x'], pin['y']) for pin in pins],
                         [(first, 'updates', 0, None, None), (second, 'updates', 1, None, None)])
        self.assertEqual(self.client.get(f'{self.board}/{first}/comments').json['comments'][0]['body'], 'Keep this')

    def test_source_pins_use_current_room_data_and_do_not_delete_it(self):
        room = f'/api/rooms/{self.room_id}'
        due = (datetime.now(timezone.utc) + timedelta(days=2)).isoformat()
        deadline = self.write(room + '/deadlines', {'title': 'Report', 'dueAt': due}).json
        event = self.write('/api/events', {'roomToken': self.token, 'title': 'Review',
                                           'startsAt': due, 'durationMinutes': 30}).json
        file = self.upload().json
        source = self.write(room + '/announcements', {'title': 'Update', 'announcement': 'Bring notes'})
        self.assertEqual(source.status_code, 201, source.json)
        announcement = self.client.get(self.board + '/sources/announcement').json['sources'][0]
        kinds = {'deadline': deadline['id'], 'event': event['id'],
                 'file': file['attachment']['id'], 'announcement': announcement['id']}
        for kind, source_id in kinds.items():
            with self.subTest(kind=kind):
                self.assertEqual(self.pin(kind, sourceId=source_id).status_code, 201)
                self.assertEqual(self.pin(kind, sourceId=source_id).status_code, 409)
        self.write(f'{room}/deadlines/{deadline["id"]}', {'title': 'Updated report', 'completed': True}, 'PATCH')
        pins = {pin['kind']: pin for pin in self.pins()}
        self.assertEqual(pins['deadline']['title'], 'Updated report')
        self.assertEqual(pins['deadline']['detail'], 'Completed')
        self.assertEqual(pins['announcement']['body'], 'Bring notes')
        with self.client.get(pins['file']['url']) as download:
            self.assertEqual(download.data, b'Hello')
        self.write(f'/api/events/{event["id"]}', method='DELETE')
        self.assertTrue(next(pin for pin in self.pins() if pin['kind'] == 'event')['unavailable'])
        self.write(f'{self.board}/{pins["file"]["id"]}', method='DELETE')
        with self.client.get(pins['file']['url']) as download:
            self.assertEqual(download.status_code, 200)

    def test_permissions_checklist_updates_and_mentions(self):
        pin = self.pin('checklist', tasks=[{'text': 'Review'}], assigneeIds=[2]).json['id']
        path = f'{self.board}/{pin}'
        task_id = self.pins()[0]['tasks'][0]['id']
        self.sign_in(2)
        self.assertEqual(self.write(path, {'lane': 'updates'}, 'PATCH').status_code, 403)
        self.assertEqual(self.write(path, method='DELETE').status_code, 403)
        self.assertEqual(self.write(f'{path}/tasks/{task_id}', {'checked': True}, 'PUT').status_code, 200)
        comments = path + '/comments'
        self.assertEqual(self.write(comments, {'body': '@Outsider Hi', 'mentionIds': [3]}).status_code, 400)
        self.assertEqual(self.write(comments, {'body': '@Owner Ready', 'mentionIds': [1]}).status_code, 201)
        self.assertEqual(self.client.get(comments).json['comments'][0]['mentions'][0]['name'], 'Owner')
        self.sign_in(3)
        self.assertEqual(self.client.get(self.board).status_code, 404)
        self.assertEqual(self.client.get(comments).status_code, 404)
        self.sign_in(4)
        self.assertEqual(self.write(path, {'content': {'title': 'Revised',
                         'tasks': [{'id': task_id, 'text': 'Review draft'}], 'assigneeIds': [2]}}, 'PATCH').status_code, 403)
        self.assertTrue(self.pins()[0]['tasks'][0]['checked'])
        self.assertEqual(self.write(path, method='DELETE').status_code, 200)
        self.assertIsNone(db.session.get(VisualComment, 1))

    def test_inline_text_is_creator_only_and_keeps_other_pin_fields(self):
        pin = self.pin('checklist', group='Planning', tasks=[{'text': 'Review'}], assigneeIds=[2]).json['id']
        path = f'{self.board}/{pin}'
        task = self.pins()[0]['tasks'][0]['id']
        self.sign_in(2)
        self.assertEqual(self.write(f'{path}/tasks/{task}', {'checked': True}, 'PUT').status_code, 200)

        body = 'First line\n' + 'More context. ' * 120
        edits = [{'text': {'field': 'title', 'value': 'Revised'}},
                 {'text': {'field': 'body', 'value': body}},
                 {'group': 'Review'}]
        for user_id in (2, 4):
            self.sign_in(user_id)
            self.assertFalse(self.pins()[0]['canEditText'])
            for edit in edits:
                self.assertEqual(self.write(path, edit, 'PATCH').status_code, 403)

        self.sign_in(1)
        self.assertTrue(self.pins()[0]['canEditText'])
        for edit in edits:
            self.assertEqual(self.write(path, edit, 'PATCH').status_code, 200)
        self.assertEqual(self.write(path, {'text': {'field': 'title', 'value': ''}}, 'PATCH').status_code, 400)
        self.assertEqual(self.write(path, {'text': {'field': 'tasks', 'value': ''}}, 'PATCH').status_code, 400)
        updated = self.pins()[0]
        self.assertEqual((updated['title'], updated['body'], updated['group']), ('Revised', body.strip(), 'Review'))
        self.assertEqual(updated['tasks'], [{'id': task, 'text': 'Review', 'checked': True}])
        self.assertEqual(updated['assigneeIds'], [2])

    def test_subheadings_are_optional_and_require_a_heading(self):
        self.assertEqual(self.pin(subheading='OAuth').status_code, 400)
        created = self.pin(group='Auth', subheading='OAuth')
        self.assertEqual(created.status_code, 201)
        path = f'{self.board}/{created.json["id"]}'
        self.assertEqual(self.pins()[0]['subheading'], 'OAuth')
        self.sign_in(4)
        self.assertEqual(self.write(path, {'subheading': 'Sessions'}, 'PATCH').status_code, 403)
        self.sign_in(1)
        self.assertEqual(self.write(path, {'subheading': 'Sessions'}, 'PATCH').status_code, 200)
        self.assertEqual(self.pins()[0]['subheading'], 'Sessions')
        self.assertEqual(self.write(path, {'group': ''}, 'PATCH').status_code, 200)
        self.assertIsNone(self.pins()[0]['subheading'])

    def test_cross_room_sources_and_unsafe_links_are_rejected(self):
        self.assertEqual(self.pin('link', url='javascript:alert(1)').status_code, 400)
        self.assertEqual(self.pin('link', url='https://example.com/draft').status_code, 201)
        other = self.write('/api/room', {'roomName': 'Other room'}).json
        other_id = self.client.get('/api/room/' + other['token'] + '/workspace').json['room']['id']
        item = self.write(f'/api/rooms/{other_id}/deadlines', {
            'title': 'Other deadline', 'dueAt': (datetime.now(timezone.utc) + timedelta(days=1)).isoformat(),
        }).json
        self.assertEqual(self.pin('deadline', sourceId=item['id']).status_code, 404)
        self.assertEqual(self.client.post(self.board, json={}).status_code, 400)

    def test_migration_keeps_existing_messages(self):
        self.assertEqual(self.send('Before visual board').status_code, 201)
        downgrade(directory=self.migrations, revision='07a4352f9648')
        self.assertNotIn('visual_pins', inspect(db.engine).get_table_names())
        upgrade(directory=self.migrations)
        self.assertEqual(self.client.get(self.root).json['messages'][0]['body'], 'Before visual board')
        self.assertEqual(self.pin().status_code, 201)
