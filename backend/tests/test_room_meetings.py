import unittest
from uuid import uuid4

import test_messaging as fixtures
from app.extensions import socketio
from app.rooms.meetings import NAMESPACE, close_call


class RoomMeetingsTest(unittest.TestCase):
    setUp = fixtures.MessagingTest.setUp
    sign_in = fixtures.MessagingTest.sign_in
    headers = fixtures.MessagingTest.headers
    write = fixtures.MessagingTest.write
    settings = fixtures.MessagingTest.settings

    def tearDown(self):
        self.sign_in(1)
        active = self.client.get(self.base + '/workspace').json.get('meeting')
        if active and active['active']:
            close_call(active['active']['id'], 'Test finished.')
        fixtures.MessagingTest.tearDown(self)

    def call_socket(self, user_id):
        self.sign_in(user_id)
        connection = socketio.test_client(self.app, namespace=NAMESPACE, flask_test_client=self.client,
                                          auth={'csrfToken': self.headers()['X-CSRFToken']})
        connection.meeting_client_key = uuid4().hex
        self.addCleanup(lambda: connection.disconnect(namespace=NAMESPACE)
                        if connection.is_connected(NAMESPACE) else None)
        return connection

    def emit(self, connection, event, payload):
        return connection.emit('meeting:' + event, payload, callback=True, namespace=NAMESPACE)

    def board(self, connection, event, **payload):
        return connection.emit('board:' + event, payload, callback=True, namespace=NAMESPACE)

    def start(self):
        response = self.write(self.base + '/meeting')
        self.assertEqual(response.status_code, 200, response.json)
        return response.json['active']['id']

    def connect_to(self, connection, code):
        return self.emit(connection, 'join', {'token': self.token, 'id': code, 'clientKey': connection.meeting_client_key})

    def test_start_and_end_invalidate_the_room_workspace(self):
        watcher = socketio.test_client(self.app, flask_test_client=self.client,
                                       auth={'csrfToken': self.headers()['X-CSRFToken']})
        self.addCleanup(watcher.disconnect)
        self.assertTrue(watcher.emit('room:join', {'token': self.token}, callback=True)['ok'])
        code = self.start()
        self.assertEqual(watcher.get_received()[-1]['name'], 'room:meeting')
        self.assertEqual(self.write(self.base + '/meeting/' + code, method='DELETE').status_code, 200)
        self.assertEqual(watcher.get_received()[-1]['name'], 'room:meeting')

    def test_project_member_starts_but_university_member_only_joins(self):
        self.sign_in(2)
        self.assertEqual(self.write(self.base + '/meeting').status_code, 403)
        self.sign_in(4)
        code = self.start()
        member = self.call_socket(2)
        self.assertTrue(self.connect_to(member, code)['ok'])
        self.assertEqual(self.write(self.base + '/meeting/' + code, method='DELETE').status_code, 403)
        self.sign_in(1)
        self.assertEqual(self.write(self.base + '/meeting/' + code, method='DELETE').status_code, 200)
        self.assertEqual(member.get_received(NAMESPACE)[-1]['name'], 'meeting:ended')
        self.settings(preset='project')
        self.sign_in(2)
        project_code = self.start()
        self.assertNotEqual(project_code, code)
        self.assertEqual(self.start(), project_code)

    def test_meeting_data_stays_scoped_and_is_discarded_on_end(self):
        code = self.start()
        owner = self.call_socket(1)
        owner_state = self.connect_to(owner, code)
        self.assertTrue(owner_state['ok'], owner_state)
        outsider = self.call_socket(3)
        self.assertFalse(self.connect_to(outsider, code)['ok'])
        self.assertFalse(self.emit(outsider, 'chat', {'body': 'outside'})['ok'])
        self.assertFalse(self.board(outsider, 'join')['ok'])

        self.assertTrue(self.emit(owner, 'chat', {'body': 'Decision made'})['ok'])
        scope = self.board(owner, 'join')['board']['generation']
        drawing = self.board(owner, 'commit', generation=scope, key=str(uuid4()),
                             element={'tool': 'pen', 'color': '#3456dd', 'strokeWidth': 4,
                                      'points': [{'x': 0, 'y': 0}, {'x': 50, 'y': 80}]})
        self.assertTrue(drawing['ok'], drawing)
        member = self.call_socket(2)
        snapshot = self.connect_to(member, code)
        self.assertEqual(snapshot['messages'][0]['body'], 'Decision made')
        self.assertEqual(self.board(member, 'join')['board']['elements'], [drawing['element']])
        self.assertEqual(len(snapshot['people']), 2)
        owner.get_received(NAMESPACE)
        member.get_received(NAMESPACE)
        candidate = {'candidate': 'candidate:test', 'sdpMLineIndex': 0}
        self.assertTrue(self.emit(member, 'signal', {'to': owner_state['self'], 'candidate': candidate})['ok'])
        self.assertEqual(owner.get_received(NAMESPACE)[0]['name'], 'meeting:signal')
        self.assertEqual(member.get_received(NAMESPACE), [])
        self.assertEqual(outsider.get_received(NAMESPACE), [])

        self.sign_in(1)
        self.assertEqual(self.write(self.base + '/meeting/' + code, method='DELETE').status_code, 200)
        replacement = self.connect_to(owner, self.start())
        self.assertEqual(self.board(owner, 'join')['board']['elements'], [])
        self.assertEqual(replacement['messages'], [])
        self.assertFalse(self.connect_to(member, code)['ok'])

    def test_meeting_board_shares_editor_actions_and_rejects_edits_from_before_clear(self):
        code = self.start()
        owner = self.call_socket(1)
        member = self.call_socket(2)
        self.assertTrue(self.connect_to(owner, code)['ok'])
        self.assertTrue(self.connect_to(member, code)['ok'])
        scope = self.board(owner, 'join')['board']['generation']
        self.board(member, 'join')

        key = str(uuid4())
        shape = {'tool': 'rectangle', 'color': '#3456dd', 'strokeWidth': 4,
                 'points': [{'x': 30, 'y': 30}, {'x': 130, 'y': 90}]}
        created = self.board(owner, 'commit', generation=scope, key=key, element=shape)
        self.assertTrue(created['ok'], created)
        item = created['element']
        self.assertEqual(self.board(owner, 'commit', generation=scope, key=key, element=shape)['element'], item)

        move = self.board(member, 'commit', generation=scope, key=str(uuid4()),
                          element={'tool': 'move', 'targets': [item['id']], 'dx': 20, 'dy': 30})
        self.assertTrue(move['ok'], move)
        eraser = self.board(member, 'commit', generation=scope, key=str(uuid4()),
                            element={'tool': 'stroke-erase', 'targets': [item['id']]})
        self.assertTrue(eraser['ok'], eraser)
        self.assertFalse(self.board(member, 'history', generation=scope, key=key, active=False)['ok'])
        self.assertFalse(self.board(owner, 'history', generation=scope, key=key, active=False)['element']['active'])
        self.assertTrue(self.board(owner, 'history', generation=scope, key=key, active=True)['element']['active'])
        self.assertEqual(len(self.board(member, 'join')['board']['elements']), 3)

        self.assertTrue(self.board(owner, 'clear', generation=scope)['ok'])
        self.assertFalse(self.board(member, 'commit', generation=scope, key=str(uuid4()), element=shape)['ok'])
        snapshot = self.board(member, 'join')['board']
        self.assertNotEqual(snapshot['generation'], scope)
        self.assertEqual(snapshot['elements'], [])

    def test_reconnect_replaces_the_stale_connection_for_one_tab(self):
        code = self.start()
        old = self.call_socket(1)
        self.assertTrue(self.connect_to(old, code)['ok'])
        scope = self.board(old, 'join')['board']['generation']
        key = str(uuid4())
        drawn = self.board(old, 'commit', generation=scope, key=key,
                           element={'tool': 'pen', 'color': '#3456dd', 'strokeWidth': 4,
                                    'points': [{'x': 0, 'y': 0}]})
        self.assertTrue(drawn['ok'], drawn)
        new = self.call_socket(1)
        new.meeting_client_key = old.meeting_client_key
        snapshot = self.connect_to(new, code)
        self.assertEqual(len(snapshot['people']), 1)
        self.assertEqual(snapshot['people'][0]['id'], snapshot['self'])
        self.assertEqual(self.board(new, 'join')['board']['elements'], [drawn['element']])
        self.assertFalse(self.board(new, 'history', generation=scope, key=key, active=False)['element']['active'])
        self.assertFalse(self.emit(old, 'chat', {'body': 'stale socket'})['ok'])

    def test_removal_and_archive_disconnect_attendees(self):
        code = self.start()
        owner = self.call_socket(1)
        member = self.call_socket(2)
        self.assertTrue(self.connect_to(owner, code)['ok'])
        self.assertTrue(self.connect_to(member, code)['ok'])
        self.sign_in(1)
        removed = self.write(self.base + '/members/2', {'reason': 'Room access changed'}, 'DELETE')
        self.assertEqual(removed.status_code, 200, removed.json)
        self.assertEqual(member.get_received(NAMESPACE)[-1]['name'], 'meeting:ended')
        self.assertFalse(self.emit(member, 'chat', {'body': 'after removal'})['ok'])
        archived = self.write(self.base + '/administration/archive', {'archived': True, 'reason': 'Closed'}, 'PUT')
        self.assertEqual(archived.status_code, 200, archived.json)
        self.assertEqual(owner.get_received(NAMESPACE)[-1]['name'], 'meeting:ended')
        self.assertFalse(self.client.get(self.base + '/workspace').json['meeting']['active'])


if __name__ == '__main__':
    unittest.main()
