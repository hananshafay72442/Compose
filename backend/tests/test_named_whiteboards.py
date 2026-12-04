import unittest
from uuid import uuid4
from flask_migrate import downgrade, upgrade
from sqlalchemy import text
import test_messaging as fixtures
from app.extensions import db, socketio


class NamedWhiteboardsTest(unittest.TestCase):
    tearDown = fixtures.MessagingTest.tearDown
    sign_in = fixtures.MessagingTest.sign_in
    headers = fixtures.MessagingTest.headers
    write = fixtures.MessagingTest.write
    settings = fixtures.MessagingTest.settings

    def setUp(self):
        fixtures.MessagingTest.setUp(self)
        self.settings(whiteboardEnabled=True, whiteboardMode='all')
        self.path = self.base + '/whiteboards'

    def socket(self):
        return socketio.test_client(self.app, flask_test_client=self.client,
                                    auth={'csrfToken': self.headers()['X-CSRFToken']})

    def commit(self, client, element=None):
        return client.emit('board:commit', {'key': str(uuid4()), 'element': element or
            {'tool': 'pen', 'color': '#7656ed', 'strokeWidth': 3, 'points': [{'x':10,'y':10},{'x':80,'y':80}]}}, callback=True)

    def test_names_limit_permissions_and_reusable_slot(self):
        first = self.client.get(self.path).json['boards'][0]
        self.assertEqual(self.write(self.path+'/'+str(first['id']), method='DELETE').status_code, 409)
        for i in range(4):
            response = self.write(self.path, {'title': f'Board {i+2}'})
            self.assertEqual(response.status_code, 201, response.json)
        self.assertEqual(self.write(self.path, {'title':'Sixth'}).status_code, 409)
        for title in ['', ' '*5, 'x'*81, 4]:
            self.assertEqual(self.write(self.path, {'title':title}).status_code, 400)
        last = response.json
        self.assertEqual(self.write(self.path+f"/{last['id']}", {'title':'  Planning  '}, 'PATCH').json['title'], 'Planning')
        self.sign_in(2)
        self.assertEqual(self.write(self.path+f"/{last['id']}", method='DELETE').status_code, 403)
        self.sign_in(1)
        self.assertEqual(self.write(self.path+f"/{last['id']}", method='DELETE').status_code, 200)
        self.assertEqual(self.write(self.path, {'title':'Replacement'}).status_code, 201)
        self.settings(whiteboardMode='admins')
        self.sign_in(2)
        self.assertFalse(self.client.get(self.path).json['canCreate'])
        self.assertEqual(self.write(self.path, {'title':'Forbidden'}).status_code, 403)
        self.sign_in(3)
        self.assertEqual(self.client.get(self.path).status_code, 404)

    def test_board_isolation_moving_undo_and_deletion(self):
        first = self.client.get(self.path).json['boards'][0]['id']
        second = self.write(self.path, {'title':'Second'}).json['id']
        one, two = self.socket(), self.socket()
        try:
            self.assertTrue(one.emit('board:join', {'token':self.token,'boardId':first}, callback=True)['ok'])
            self.assertTrue(two.emit('board:join', {'token':self.token,'boardId':second}, callback=True)['ok'])
            one.get_received(); two.get_received()
            drawing = self.commit(one)['element']
            self.assertFalse(any(event['name']=='board:change' for event in two.get_received()))
            wrong = self.commit(two, {'tool':'move','targets':[drawing['id']],'dx':20,'dy':30})
            self.assertFalse(wrong['ok'])
            key = str(uuid4())
            moved = one.emit('board:commit', {'key':key,'element':{'tool':'move','targets':[drawing['id']],'dx':20,'dy':30}}, callback=True)
            self.assertTrue(moved['ok'], moved)
            self.assertEqual(moved['element']['dx'],20)
            undone = one.emit('board:history', {'key':key,'active':False}, callback=True)
            self.assertFalse(undone['element']['active'])
            self.assertFalse(two.emit('board:history', {'key':key,'active':True}, callback=True)['ok'])
            self.assertEqual(two.emit('board:join', {'token':self.token,'boardId':second}, callback=True)['board']['elements'], [])
            self.assertEqual(self.write(self.path+f'/{second}', method='DELETE').status_code,200)
            self.assertFalse(self.commit(two)['ok'])
        finally:
            one.disconnect(); two.disconnect()

    def test_existing_drawings_survive_migration(self):
        downgrade(directory=self.migrations, revision='b67a9012fe34')
        key = str(uuid4())
        db.session.execute(text("INSERT INTO board_elements(room_id,author_id,action_key,element,active,created_at) VALUES (:room,1,:key,:element,1,CURRENT_TIMESTAMP)"),
            {'room':self.room_id,'key':key,'element':'{"tool":"pen","color":"#000","strokeWidth":2,"points":[{"x":1,"y":2}]} '})
        db.session.commit()
        upgrade(directory=self.migrations)
        rows = self.client.get(self.path).json['boards']
        self.assertEqual(len(rows),1)
        client = self.socket()
        try:
            snapshot = client.emit('board:join', self.token, callback=True)
            self.assertEqual(len(snapshot['board']['elements']),1)
            self.assertEqual(snapshot['board']['elements'][0]['points'],[{'x':1,'y':2}])
        finally: client.disconnect()

    def test_simultaneous_catalog_requests_keep_one_default_and_enforce_limit(self):
        from concurrent.futures import ThreadPoolExecutor
        headers = self.headers()
        cookie = self.client.get_cookie('session').value
        def request(method):
            client = self.app.test_client()
            client.set_cookie('session', cookie)
            return client.open(self.path, method=method, json={'title':'Concurrent board'} if method=='POST' else None, headers=headers)
        with ThreadPoolExecutor(max_workers=6) as pool:
            responses = list(pool.map(request, ['GET']*6))
            self.assertTrue(all(response.status_code==200 and len(response.json['boards'])==1 for response in responses))
            responses = list(pool.map(request, ['POST']*6))
            self.assertEqual(sorted(response.status_code for response in responses),[201,201,201,201,409,409])
        self.assertEqual(len(self.client.get(self.path).json['boards']),5)

    def test_removed_member_cannot_receive_scoped_drawing_events(self):
        board = self.client.get(self.path).json['boards'][0]['id']
        owner = self.socket()
        owner.emit('board:join', {'token':self.token,'boardId':board}, callback=True)
        self.sign_in(2)
        member = self.socket()
        member.emit('board:join', {'token':self.token,'boardId':board}, callback=True)
        self.sign_in(1)
        try:
            self.assertEqual(self.write(self.base+'/members/2',{'reason':'Removed for access test'},method='DELETE').status_code,200)
            member.get_received()
            self.assertTrue(self.commit(owner)['ok'])
            self.assertFalse(any(event['name']=='board:change' for event in member.get_received()))
            self.assertFalse(self.commit(member)['ok'])
        finally:
            owner.disconnect();member.disconnect()
