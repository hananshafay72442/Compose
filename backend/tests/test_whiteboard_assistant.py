import json
import unittest
from unittest.mock import patch
from uuid import uuid4

import test_named_whiteboards as fixtures
from app.performance_limits import TokenBudget
from app.whiteboard import assistant
from app.whiteboard.events import normalize
from app.rooms.permissions import RoomAccessError


class AssistantTest(unittest.TestCase):
    tearDown = fixtures.NamedWhiteboardsTest.tearDown
    headers = fixtures.NamedWhiteboardsTest.headers
    sign_in = fixtures.NamedWhiteboardsTest.sign_in
    write = fixtures.NamedWhiteboardsTest.write
    settings = fixtures.NamedWhiteboardsTest.settings
    socket = fixtures.NamedWhiteboardsTest.socket

    def setUp(self):
        fixtures.NamedWhiteboardsTest.setUp(self)
        self.board = self.client.get(self.path).json['boards'][0]['id']
        self.route = f'{self.path}/{self.board}/suggest'
        self.app.config['GROQ_API_KEY'] = 'test-key'
        self.enterContext(patch.object(assistant, 'budget', TokenBudget()))

    @patch('app.whiteboard.assistant.requests.post')
    def test_access_and_missing_key(self, post):
        self.assertEqual(self.write(self.route, {'prompt': ' '}).status_code, 400)
        self.assertEqual(self.write(self.path+'/meeting/suggest', {'prompt': 'Fish'}).status_code, 403)
        self.settings(whiteboardMode='admins')
        self.sign_in(2)
        self.assertEqual(self.write(self.route, {'prompt': 'A fish'}).status_code, 403)
        self.sign_in(1)
        self.app.config['GROQ_API_KEY'] = ''
        self.assertEqual(self.write(self.route, {'prompt': 'A fish'}).status_code, 503)
        post.assert_not_called()

    @patch('app.whiteboard.assistant.requests.post')
    def test_one_prompt_only_and_bounded_output(self, post):
        shapes = [['ellipse', 20, 40, 160, 90, '#113355']]
        result = post.return_value
        result.status_code = 200
        result.json.return_value = {'choices': [{'message': {'content': json.dumps({'shapes': shapes})}}]}
        response = self.write(self.route, {'prompt': 'A fish', 'board': 'private'})
        self.assertEqual(response.json, {'shapes': shapes})
        sent = post.call_args.kwargs['json']
        self.assertEqual(sent['messages'][1:], [{'role': 'user', 'content': 'A fish'}])
        self.assertNotIn('private', str(sent))
        result.json.return_value = {'choices': [{'message': {'content': '{"shapes":[["eraser"]]}'}}]}
        self.assertEqual(self.write(self.route, {'prompt': 'A fish'}).status_code, 502)
        result.status_code = 429
        self.assertEqual(self.write(self.route, {'prompt': 'A fish'}).status_code, 429)
        self.assertEqual(self.write(self.route, {'prompt': 'A fish'}).status_code, 429)
        self.assertEqual(post.call_count, 3)

    def test_sketch_is_one_history_action(self):
        mark = {'tool': 'line', 'points': [{'x': 10, 'y': 0}, {'x': 20, 'y': 10}],
                'color': '#445566', 'strokeWidth': 2}
        for tool in ('sketch', 'move', 'eraser', 'stroke-erase'):
            with self.assertRaises(RoomAccessError):
                normalize({'tool': 'sketch', 'parts': [dict(mark, tool=tool)]})
        sock = self.socket()
        self.addCleanup(sock.disconnect)
        key = str(uuid4())
        join = {'token': self.token, 'boardId': self.board}
        sock.emit('board:join', join, callback=True)
        result = sock.emit('board:commit', {'key': key, 'element': {
            'tool': 'sketch', 'parts': [mark, dict(mark, tool='ellipse')]}}, callback=True)
        self.assertTrue(result['ok'], result)
        self.assertEqual(len(result['element']['parts']), 2)
        sock.emit('board:history', {'key': key, 'active': False}, callback=True)
        rows = sock.emit('board:join', join, callback=True)['board']['elements']
        self.assertEqual(len(rows), 1)
        self.assertFalse(rows[0]['active'])
