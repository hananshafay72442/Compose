import unittest
from unittest.mock import Mock, patch
from uuid import uuid4

import requests

import test_messaging as fixtures
from app.extensions import db, socketio
from app.models import PushSubscription, Room, RoomAlert, RoomAlertSetting, RoomPushDelivery, UserSettings
from app.models.messaging import utc_now
from app.models.meetings import RoomMeeting
from app.notifications.room_push import delivery_window, push_content
from app.rooms import meetings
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

    def test_cloudflare_turn_issues_browser_credentials_after_admission(self):
        self.app.config.update(
            MEETING_CLOUDFLARE_TURN_KEY_ID="key-id",
            MEETING_CLOUDFLARE_TURN_KEY_SECRET="key-secret",
        )
        code = self.start()
        outsider = self.call_socket(3)
        member = self.call_socket(2)
        relay = {
            "urls": ["turn:turn.cloudflare.com:3478?transport=udp", "turns:turn.cloudflare.com:443?transport=tcp"],
            "username": "temporary-user",
            "credential": "temporary-credential",
        }

        def issue_credentials(*args, **kwargs):
            self.assertFalse(db.session().in_transaction())
            return Mock(status_code=201, json=Mock(return_value={
                "iceServers": [
                    {"urls": ["stun:stun.cloudflare.com:3478"]},
                    {**relay, "urls": relay["urls"] + ["turn:unexpected.example:443"], "secret": "key-secret"},
                ],
            }))

        with patch("app.rooms.meeting_turn.requests.post", side_effect=issue_credentials) as post:
            self.assertFalse(self.connect_to(outsider, code)["ok"])
            post.assert_not_called()
            joined = self.connect_to(member, code)
            self.assertTrue(joined["ok"], joined)
            self.assertEqual(joined["iceServers"], [{"urls": "stun:stun.l.google.com:19302"}, relay])
            post.assert_called_once_with(
                "https://rtc.live.cloudflare.com/v1/turn/keys/key-id/credentials/generate-ice-servers",
                headers={"Authorization": "Bearer key-secret"},
                json={"ttl": 9 * 3600},
                timeout=(1.5, 2.5),
                allow_redirects=False,
            )

    def test_cloudflare_failure_keeps_existing_turn_fallback(self):
        self.app.config.update(
            MEETING_CLOUDFLARE_TURN_KEY_ID="key-id",
            MEETING_CLOUDFLARE_TURN_KEY_SECRET="key-secret",
            MEETING_TURN_URLS="turn:relay.example:3478",
            MEETING_TURN_SECRET="shared-secret",
        )
        code = self.start()
        member = self.call_socket(2)
        with patch("app.rooms.meeting_turn.requests.post", side_effect=requests.Timeout):
            joined = self.connect_to(member, code)
        self.assertTrue(joined["ok"], joined)
        self.assertEqual(joined["iceServers"][0], {"urls": "stun:stun.l.google.com:19302"})
        self.assertEqual(joined["iceServers"][1]["urls"], ["turn:relay.example:3478"])
        self.assertTrue(joined["iceServers"][1]["username"].endswith(":2"))
        self.assertTrue(joined["iceServers"][1]["credential"])

    def test_metered_turn_returns_relay_credentials_without_exposing_api_key(self):
        self.app.config.update(
            MEETING_METERED_TURN_DOMAIN="compose-fixture.metered.live",
            MEETING_METERED_TURN_API_KEY="metered-api-key",
            MEETING_CLOUDFLARE_TURN_KEY_ID="cloudflare-key",
            MEETING_CLOUDFLARE_TURN_KEY_SECRET="cloudflare-secret",
        )
        code = self.start()
        outsider = self.call_socket(3)
        member = self.call_socket(2)
        url = "turns:global.relay.metered.ca:443?transport=tcp"
        credential = {"urls": url, "username": "relay-user", "credential": "relay-password"}
        response = Mock(status_code=200, json=Mock(return_value=[
            {"urls": "stun:stun.relay.metered.ca:80"},
            {**credential, "apiKey": "metered-api-key"},
            {**credential, "urls": "turns:global.relay.metered.ca.invalid:443?transport=tcp"},
        ]))

        with patch("app.rooms.meeting_turn.requests.get", return_value=response) as get, \
                patch("app.rooms.meeting_turn.requests.post") as post:
            self.assertFalse(self.connect_to(outsider, code)["ok"])
            get.assert_not_called()
            joined = self.connect_to(member, code)
            post.assert_not_called()

        self.assertTrue(joined["ok"], joined)
        self.assertEqual(joined["iceServers"], [
            {"urls": "stun:stun.l.google.com:19302"},
            {**credential, "urls": [url]},
        ])
        get.assert_called_once_with(
            "https://compose-fixture.metered.live/api/v1/turn/credentials",
            params={"apiKey": "metered-api-key"},
            timeout=(1.5, 2.5),
            allow_redirects=False,
        )

    def test_metered_rejects_a_domain_outside_the_provider(self):
        self.app.config.update(
            MEETING_METERED_TURN_DOMAIN="compose-fixture.metered.live.invalid",
            MEETING_METERED_TURN_API_KEY="metered-api-key",
        )
        code = self.start()
        member = self.call_socket(2)
        with patch("app.rooms.meeting_turn.requests.get") as get:
            joined = self.connect_to(member, code)
            get.assert_not_called()
        self.assertTrue(joined["ok"], joined)
        self.assertEqual(joined["iceServers"], [{"urls": "stun:stun.l.google.com:19302"}])

    def test_start_and_end_invalidate_the_room_workspace(self):
        watcher = socketio.test_client(self.app, flask_test_client=self.client,
                                       auth={'csrfToken': self.headers()['X-CSRFToken']})
        self.addCleanup(watcher.disconnect)
        self.assertTrue(watcher.emit('room:join', {'token': self.token}, callback=True)['ok'])
        code = self.start()
        self.assertEqual(watcher.get_received()[-1]['name'], 'room:meeting')
        self.assertEqual(self.write(self.base + '/meeting/' + code, method='DELETE').status_code, 200)
        self.assertEqual(watcher.get_received()[-1]['name'], 'room:meeting')

    def test_lobby_roster_counts_members_once_and_invalidates_on_changes(self):
        watcher = socketio.test_client(self.app, flask_test_client=self.client,
                                       auth={'csrfToken': self.headers()['X-CSRFToken']})
        self.addCleanup(watcher.disconnect)
        self.assertTrue(watcher.emit('room:join', {'token': self.token}, callback=True)['ok'])
        code = self.start()
        watcher.get_received()

        def roster():
            active = self.client.get(self.base + '/workspace').json['meeting']['active']
            self.assertEqual(set(active), {'id', 'canEnd', 'participantIds'})
            return active['participantIds']

        def changes():
            return [event['args'][0] for event in watcher.get_received() if event['name'] == 'room:meeting']

        self.assertEqual(roster(), [])
        owner, duplicate, member = self.call_socket(1), self.call_socket(1), self.call_socket(2)
        self.assertTrue(self.connect_to(owner, code)['ok'])
        self.assertEqual(changes(), [{'roster': True}])
        self.assertTrue(self.connect_to(duplicate, code)['ok'])
        self.assertEqual(changes(), [])
        self.assertEqual(roster(), [1])
        self.assertTrue(self.connect_to(member, code)['ok'])
        self.assertEqual(roster(), [1, 2])
        self.assertEqual(changes(), [{'roster': True}])
        owner.disconnect(namespace=NAMESPACE)
        self.assertEqual(roster(), [1, 2])
        self.assertEqual(changes(), [])
        duplicate.disconnect(namespace=NAMESPACE)
        self.assertEqual(roster(), [2])
        self.assertEqual(changes(), [{'roster': True}])
        member.disconnect(namespace=NAMESPACE)
        self.assertEqual(changes(), [{}])
        self.assertIsNone(self.client.get(self.base + '/workspace').json['meeting']['active'])

    def test_last_leave_ends_meeting_and_updates_room(self):
        watcher = socketio.test_client(self.app, flask_test_client=self.client,
                                       auth={'csrfToken': self.headers()['X-CSRFToken']})
        self.addCleanup(watcher.disconnect)
        self.assertTrue(watcher.emit('room:join', {'token': self.token}, callback=True)['ok'])
        code = self.start()
        owner = self.call_socket(1)
        self.assertTrue(self.connect_to(owner, code)['ok'])
        self.assertTrue(self.emit(owner, 'chat', {'body': 'Temporary'})['ok'])
        watcher.get_received()
        owner.disconnect(namespace=NAMESPACE)
        self.assertIsNone(self.client.get(self.base + '/workspace').json['meeting']['active'])
        self.assertNotIn(code, meetings.sessions)
        self.assertEqual(watcher.get_received()[-1]['name'], 'room:meeting')
        next_code = self.start()
        self.assertNotEqual(next_code, code)
        other = self.call_socket(2)
        self.assertFalse(self.connect_to(other, code)['ok'])
        self.assertEqual(self.connect_to(other, next_code)['messages'], [])

    def test_host_leaving_keeps_call_until_last_regular_member_leaves(self):
        code = self.start()
        owner, member = self.call_socket(1), self.call_socket(2)
        self.assertTrue(self.connect_to(owner, code)['ok'])
        self.assertTrue(self.connect_to(member, code)['ok'])
        owner.disconnect(namespace=NAMESPACE)
        self.assertTrue(self.emit(member, 'chat', {'body': 'Still here'})['ok'])
        active = self.client.get(self.base + '/workspace').json['meeting']['active']
        self.assertEqual(active['id'], code)
        self.assertFalse(active['canEnd'])
        member.disconnect(namespace=NAMESPACE)
        self.assertIsNone(self.client.get(self.base + '/workspace').json['meeting']['active'])
        self.assertNotIn(code, meetings.sessions)

    def test_empty_check_never_closes_a_new_arrival_or_replacement(self):
        code = self.start()
        owner, member = self.call_socket(1), self.call_socket(2)
        sid = self.connect_to(owner, code)['self']
        with meetings.state_lock:
            empty = meetings.remove_connection(sid)
        self.assertTrue(self.connect_to(member, code)['ok'])
        meetings.end_if_empty(empty)
        self.assertTrue(self.emit(member, 'chat', {'body': 'New arrival'})['ok'])
        member.disconnect(namespace=NAMESPACE)
        self.sign_in(1)
        replacement = self.start()
        self.assertNotEqual(replacement, code)
        meetings.end_if_empty(empty)
        self.assertEqual(self.client.get(self.base + '/workspace').json['meeting']['active']['id'], replacement)

    def test_last_socket_keeps_its_reconnect_window_before_automatic_end(self):
        code = self.start()
        owner = self.call_socket(1)
        peer_id = self.connect_to(owner, code)['self']
        with patch.object(meetings, 'request', Mock(sid=peer_id)), patch.object(socketio, 'start_background_task') as timer:
            meetings.disconnect('transport close')
        self.assertEqual(self.client.get(self.base + '/workspace').json['meeting']['active']['id'], code)
        db.session.remove()
        with patch.object(socketio, 'sleep') as sleep:
            callback, *args = timer.call_args.args
            callback(*args)
            sleep.assert_called_once_with(meetings.REJOIN_SECONDS)
        self.assertIsNone(self.client.get(self.base + '/workspace').json['meeting']['active'])
        self.assertNotIn(code, meetings.sessions)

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

    def test_start_notifies_other_members_once_and_only_pushes_while_active(self):
        db.session.add_all([
            RoomAlertSetting(room_id=self.room_id, user_id=4),
            UserSettings(user_id=2, notifications_enabled=True, push_enabled=True),
            PushSubscription(user_id=2, endpoint_hash='member', endpoint='https://push.example.test/member',
                             p256dh='key', auth='auth'),
        ])
        db.session.commit()
        self.sign_in(2)
        watcher = socketio.test_client(self.app, flask_test_client=self.client,
                                       auth={'csrfToken': self.headers()['X-CSRFToken']})
        self.addCleanup(watcher.disconnect)
        self.assertEqual(watcher.get_received(), [])
        self.sign_in(1)
        code = self.start()
        self.assertEqual(self.start(), code)
        self.assertEqual([event['name'] for event in watcher.get_received()], ['notifications:changed'])
        alerts = db.session.scalars(db.select(RoomAlert).where(RoomAlert.kind == 'meeting')).all()
        self.assertEqual([row.user_id for row in alerts], [2])
        [delivery] = db.session.scalars(db.select(RoomPushDelivery)).all()
        sub = db.session.get(PushSubscription, delivery.subscription_id)
        meeting = db.session.get(RoomMeeting, self.room_id)
        self.assertEqual(delivery_window(alerts[0], sub, utc_now())[1], meeting.expires_at)
        self.assertEqual(push_content(alerts[0], db.session.get(Room, self.room_id))['title'], 'Meeting started')
        self.sign_in(2)
        inbox = self.client.get('/api/notifications/room-activity').json['notifications']
        self.assertEqual(inbox[0]['url'], f'/dashboard/rooms/{self.token}?view=meeting')
        self.sign_in(1)
        self.assertEqual(self.write(self.base + '/meeting/' + code, method='DELETE').status_code, 200)
        self.assertIsNone(delivery_window(alerts[0], sub, utc_now()))

    def test_board_presentation_is_shared_with_current_and_later_participants(self):
        self.settings(whiteboardEnabled=True)
        board = self.write(self.base + '/whiteboards', {'title': 'Planning'}).json['id']
        code = self.start()
        owner = self.call_socket(1)
        member = self.call_socket(2)
        self.connect_to(owner, code)
        self.connect_to(member, code)
        self.assertEqual(self.emit(owner, 'present', {'view': 'saved', 'boardId': -1})['status'], 404)
        for view in ('sketch', 'visual', 'saved'):
            member.get_received(NAMESPACE)
            result = self.emit(owner, 'present', {'view': view, 'boardId': board})
            self.assertTrue(result['ok'], result)
            [event] = member.get_received(NAMESPACE)
            self.assertEqual(event['name'], 'meeting:presentation')
            presentation = event['args'][0]['presentation']
            self.assertEqual(presentation['view'], view)
            self.assertEqual(presentation['boardId'], board if view == 'saved' else None)
        late = self.call_socket(4)
        self.assertEqual(self.connect_to(late, code)['presentation'], presentation)
        self.assertEqual(self.emit(member, 'present', {'view': None})['status'], 409)
        self.sign_in(1)
        self.assertEqual(self.write(self.base + '/whiteboards/' + str(board), method='DELETE').status_code, 200)
        self.assertIsNone(late.get_received(NAMESPACE)[-1]['args'][0]['presentation'])
        self.assertTrue(self.emit(owner, 'present', {'view': 'sketch'})['ok'])
        owner.disconnect(namespace=NAMESPACE)
        events = [event for event in late.get_received(NAMESPACE) if event['name'] == 'meeting:presentation']
        self.assertIsNone(events[-1]['args'][0]['presentation'])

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
        candidate = {'candidate': 'candidate:test', 'sdpMLineIndex': 0, 'sdpMid': '0', 'usernameFragment': 'next'}
        self.assertTrue(self.emit(member, 'signal', {'to': owner_state['self'], 'candidate': candidate})['ok'])
        received = owner.get_received(NAMESPACE)[0]
        self.assertEqual(received['name'], 'meeting:signal')
        self.assertEqual(received['args'][0]['candidate'], candidate)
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

    def test_interruption_preserves_hand_presentation_and_routes_to_new_socket(self):
        code = self.start()
        old, listener = self.call_socket(1), self.call_socket(2)
        peer_id = self.connect_to(old, code)['self']
        other_id = self.connect_to(listener, code)['self']
        self.assertTrue(self.emit(old, 'status', {'hand': True, 'camera': True})['ok'])
        self.assertTrue(self.emit(old, 'present', {'view': 'visual'})['ok'])
        listener.get_received(NAMESPACE)
        with patch.object(meetings, 'request', Mock(sid=peer_id)), patch.object(socketio, 'start_background_task') as timer:
            meetings.disconnect('transport close')
        self.assertTrue(meetings.connections[peer_id].people[peer_id].interrupted)
        new = self.call_socket(1)
        new.meeting_client_key = old.meeting_client_key
        snapshot = self.emit(new, 'join', {'token': self.token, 'id': code, 'clientKey': new.meeting_client_key,
                                          'resumeId': peer_id})
        self.assertEqual(snapshot['self'], peer_id)
        self.assertEqual(snapshot['presentation']['presenter'], peer_id)
        self.assertEqual(len(snapshot['people']), 2)
        person = next(p for p in snapshot['people'] if p['id'] == peer_id)
        self.assertTrue(person['hand'] and person['camera'])
        self.assertFalse(person['reconnecting'])
        self.assertFalse(self.emit(old, 'status', {'hand': False})['ok'])
        with patch.object(socketio, 'sleep'):
            callback, *args = timer.call_args.args
            callback(*args)
        self.assertFalse(any(e['name'] == 'meeting:left' for e in listener.get_received(NAMESPACE)))
        candidate = {'candidate': 'candidate:test', 'sdpMid': '0'}
        new.get_received(NAMESPACE)
        for source, target, sender, recipient in [(listener, peer_id, other_id, new), (new, other_id, peer_id, listener)]:
            self.assertTrue(self.emit(source, 'signal', {'to': target, 'candidate': candidate})['ok'])
            signal = next(e for e in recipient.get_received(NAMESPACE) if e['name'] == 'meeting:signal')
            self.assertEqual(signal['args'][0]['from'], sender)
        self.assertTrue(self.emit(new, 'present', {'view': None})['ok'])
        new.disconnect(namespace=NAMESPACE)
        left = next(e for e in listener.get_received(NAMESPACE) if e['name'] == 'meeting:left')
        self.assertEqual(left['args'][0], peer_id)

    def test_interruption_expires_and_cannot_be_claimed_by_another_user(self):
        code = self.start()
        owner, member = self.call_socket(1), self.call_socket(2)
        peer_id = self.connect_to(owner, code)['self']
        with patch.object(meetings, 'request', Mock(sid=peer_id)), patch.object(socketio, 'start_background_task') as timer:
            meetings.disconnect('ping timeout')
        snapshot = self.emit(member, 'join', {'token': self.token, 'id': code, 'clientKey': owner.meeting_client_key,
                                             'resumeId': peer_id})
        self.assertNotEqual(snapshot['self'], peer_id)
        self.assertEqual(len(snapshot['people']), 2)
        with patch.object(socketio, 'sleep'):
            callback, *args = timer.call_args.args
            callback(*args)
        self.assertNotIn(peer_id, meetings.connections)
        self.assertEqual(len(meetings.sessions[code].people), 1)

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
