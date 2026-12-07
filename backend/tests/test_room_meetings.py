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

        self.assertTrue(self.emit(owner, 'chat', {'body': 'Decision made'})['ok'])
        self.assertTrue(self.emit(owner, 'stroke', {'color': '#3456dd', 'points': [[0, 0], [50, 80]]})['ok'])
        member = self.call_socket(2)
        snapshot = self.connect_to(member, code)
        self.assertEqual(snapshot['messages'][0]['body'], 'Decision made')
        self.assertEqual(snapshot['strokes'][0]['points'], [[0, 0], [50, 80]])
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
        self.assertEqual(replacement['strokes'], [])
        self.assertEqual(replacement['messages'], [])
        self.assertFalse(self.connect_to(member, code)['ok'])

    def test_reconnect_replaces_the_stale_connection_for_one_tab(self):
        code = self.start()
        old = self.call_socket(1)
        self.assertTrue(self.connect_to(old, code)['ok'])
        new = self.call_socket(1)
        new.meeting_client_key = old.meeting_client_key
        snapshot = self.connect_to(new, code)
        self.assertEqual(len(snapshot['people']), 1)
        self.assertEqual(snapshot['people'][0]['id'], snapshot['self'])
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
