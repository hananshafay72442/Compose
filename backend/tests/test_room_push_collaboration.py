import json
import unittest
from datetime import timedelta
from unittest.mock import patch
from app.extensions import db
from app.models import RoomAlert, RoomAlertSetting, RoomDeadline, UserSettings, PushSubscription, RoomPushDelivery
from app.models.messaging import RoomMessage, utc_now
from app.notifications.room_alerts import enqueue
from app.notifications.room_push import deliver_room_push, generate_offline_deadlines
from sqlalchemy import event, select
import test_messaging as fixtures

class PushCollaborationTest(unittest.TestCase):
    setUp=fixtures.MessagingTest.setUp
    tearDown=fixtures.MessagingTest.tearDown
    sign_in=fixtures.MessagingTest.sign_in
    headers=fixtures.MessagingTest.headers
    write=fixtures.MessagingTest.write

    def test_bridge_requires_secret_and_membership(self):
        self.app.config['COLLAB_INTERNAL_SECRET']='s'*64
        doc=self.write(self.base+'/documents',{'title':'Shared'}).json
        path=self.base+'/documents/'+str(doc['id'])+'/collaboration-ticket'
        ticket=self.write(path,{}).json
        body={'document':ticket['name'],'token':ticket['token']}
        headers={'X-Collaboration-Secret':'s'*64}
        self.assertEqual(self.client.post('/internal/collaboration/authenticate',json=body,headers=headers).status_code,200)
        self.assertEqual(self.client.post('/internal/collaboration/authenticate',json=body).status_code,404)
        self.sign_in(3)
        self.assertEqual(self.write(path,{}).status_code,404)

    def test_authorize_rechecks_membership_version_and_archive(self):
        from app.models import Room, RoomMember, User
        self.app.config['COLLAB_INTERNAL_SECRET']='s'*64
        response=self.write(self.base+'/documents',{'title':'Authorization regression'})
        self.assertEqual(response.status_code,201)
        name='doc-'+str(response.json['id'])
        headers={'X-Collaboration-Secret':'s'*64}
        version=db.session.get(User,2).session_version
        path='/internal/collaboration/authorize'
        body={'document':name,'uid':2,'version':version}
        def authorize(**changes):
            return self.client.post(path,json={**body,**changes},headers=headers)
        allowed=authorize()
        self.assertEqual(allowed.status_code,200)
        self.assertEqual(allowed.json,{'uid':2,'version':version,'name':'Member','readOnly':False})
        self.assertEqual(self.client.post(path,json=body).status_code,404)
        self.assertEqual(authorize(uid=3).status_code,403)
        self.assertEqual(authorize(version=version+1).status_code,403)
        self.assertEqual(authorize(document='invalid').status_code,404)
        self.assertEqual(authorize(uid=True).status_code,403)
        for invalid in (0,-1,2**100):
            self.assertEqual(authorize(uid=invalid).status_code,403)
        for invalid in (-1,2**100,True):
            self.assertEqual(authorize(version=invalid).status_code,403)
        room=db.session.get(Room,self.room_id)
        room.archived_at=utc_now()
        db.session.commit()
        self.assertTrue(authorize().json['readOnly'])
        room.archived_at=None
        member=db.session.get(RoomMember,(self.room_id,2))
        db.session.delete(member)
        db.session.commit()
        self.assertEqual(authorize().status_code,403)

    def test_room_alert_queues_and_deduplicates_device_push(self):
        self.app.config.update(VAPID_PRIVATE_KEY='test',VAPID_PUBLIC_KEY='test',VAPID_SUBJECT='mailto:test@example.com')
        settings=db.session.get(UserSettings,2)
        if not settings:
            settings=UserSettings(user_id=2)
            db.session.add(settings)
        settings.notifications_enabled=settings.push_enabled=True
        db.session.add(PushSubscription(user_id=2,endpoint_hash='a'*64,endpoint='https://fcm.googleapis.com/fcm/send/test',p256dh='test',auth='test'))
        db.session.commit()
        self.assertTrue(enqueue(self.room_id,2,'test-push','mention','room','Mention',{'kind':'room','id':self.room_id}))
        self.assertFalse(enqueue(self.room_id,2,'test-push','mention','room','Mention',{'kind':'room','id':self.room_id}))
        db.session.commit()
        delivered=[]
        self.assertEqual(deliver_room_push(sender=lambda **kw:delivered.append(kw)),1)
        self.assertEqual(deliver_room_push(sender=lambda **kw:delivered.append(kw)),0)
        self.assertEqual(len(delivered),1)

    def test_inbox_loads_chat_previews_in_one_query(self):
        for number in range(5):
            message = RoomMessage(room_id=self.room_id, group_id=self.group_id, sender_id=1,
                                  body=f'Message {number}', kind='text')
            db.session.add(message)
            db.session.flush()
            db.session.add(RoomAlert(user_id=2, room_id=self.room_id, kind='message',
                                     title='Message', event_key=f'message:{message.id}', group_key='chat',
                                     source={'kind': 'message', 'id': message.id}))
        db.session.commit()
        self.sign_in(2)

        lookups = []

        def count_previews(_connection, _cursor, statement, *_args):
            if 'FROM room_messages' in statement and 'JOIN room_groups' in statement:
                lookups.append(statement)

        event.listen(db.engine, 'before_cursor_execute', count_previews)
        try:
            response = self.client.get('/api/notifications/room-activity')
        finally:
            event.remove(db.engine, 'before_cursor_execute', count_previews)
        self.assertEqual(response.status_code, 200)
        self.assertEqual([row['chat']['preview'] for row in response.json['notifications']],
                         [f'Message {n}' for n in reversed(range(5))])
        self.assertEqual(len(lookups), 1)

    def test_room_publications_notify_members_and_queue_only_opted_in_devices(self):
        self.app.config.update(VAPID_PRIVATE_KEY='test', VAPID_PUBLIC_KEY='test', VAPID_SUBJECT='mailto:test@example.com')
        for uid in (1, 2, 3, 4):
            self.sign_in(uid)
            response = self.write('/api/account/settings', {'notificationsEnabled': uid != 4, 'pushEnabled': True}, 'PATCH')
            self.assertEqual(response.status_code, 200)
            db.session.add(PushSubscription(user_id=uid, endpoint_hash=str(uid) * 64,
                endpoint=f'https://fcm.googleapis.com/fcm/send/test-{uid}', p256dh='test', auth='test'))
            db.session.commit()
        self.sign_in(1)
        root = f'/api/rooms/{self.room_id}'
        with patch('app.notifications.room_alerts.socketio.emit') as emit:
            announcement = self.write(root + '/announcements', {'title': 'Lab update', 'announcement': 'See the new schedule.'})
            deadline = self.write(root + '/deadlines', {'title': 'Final report',
                'dueAt': (utc_now() + timedelta(days=10)).isoformat() + 'Z'})
        self.assertEqual(announcement.status_code, 201)
        self.assertEqual(deadline.status_code, 201)
        self.assertEqual([call.kwargs['to'] for call in emit.call_args_list].count('user:2'), 2)
        self.assertEqual([call.kwargs['to'] for call in emit.call_args_list].count('user:4'), 2)

        room_url = f'/dashboard/rooms/{self.token}'
        expected = {
            'announcement': ('Lab update', f"{room_url}?view=announcements&announcement={announcement.json['id']}"),
            'deadline_created': ('Final report', f"{room_url}?view=deadlines&deadline={deadline.json['id']}"),
        }
        for uid in (1, 2, 3, 4):
            self.sign_in(uid)
            response = self.client.get('/api/notifications/room-activity')
            self.assertEqual(response.status_code, 200)
            actual = {row['kind']: (row['title'], row['url']) for row in response.json['notifications']}
            self.assertEqual(actual, expected if uid in (2, 4) else {})

        self.sign_in(1)
        db.session.add(RoomAlertSetting(room_id=self.room_id, user_id=4))
        db.session.commit()
        removed = self.write(root + '/announcements', {'title': 'Withdrawn', 'announcement': 'Draft'})
        self.assertEqual(removed.status_code, 201)
        self.assertEqual(db.session.scalars(select(RoomAlert.user_id).where(RoomAlert.title == 'Withdrawn')).all(), [2])
        self.assertEqual(self.write(f"{root}/announcements/{removed.json['id']}", method='DELETE').status_code, 200)

        sent = []
        self.assertEqual(deliver_room_push(sender=lambda **request: sent.append(request)), 2)
        self.assertEqual(deliver_room_push(sender=lambda **request: sent.append(request)), 0)
        self.assertEqual({request['subscription_info']['endpoint'].rsplit('/', 1)[1] for request in sent}, {'test-2'})
        content = {data['title']: data for data in (json.loads(request['data']) for request in sent)}
        self.assertEqual(content['New announcement']['url'], expected['announcement'][1])
        self.assertEqual(content['New announcement']['body'], 'Lab update\nTeam')
        self.assertEqual(content['New deadline']['url'], expected['deadline_created'][1])
        self.assertTrue(content['New deadline']['body'].startswith('Final report\nDue:'))

    def test_offline_deadlines_use_each_members_saved_preference(self):
        self.app.config.update(VAPID_PRIVATE_KEY='test', VAPID_PUBLIC_KEY='test', VAPID_SUBJECT='mailto:test@example.com')
        self.assertEqual(self.client.get('/api/account').json['settings']['deadlineReminderMinutes'], 1440)
        for uid, minutes in [(1, 15), (2, 10080), (4, 0)]:
            self.sign_in(uid)
            result = self.write('/api/account/settings', {'deadlineReminderMinutes': minutes, 'pushEnabled': True, 'deadlineFifteenEnabled': False, 'deadlineDueEnabled': False}, 'PATCH')
            self.assertEqual(result.json['settings']['deadlineReminderMinutes'], minutes)
            db.session.add(PushSubscription(user_id=uid, endpoint_hash=str(uid) * 64,
                endpoint=f'https://fcm.googleapis.com/fcm/send/test-{uid}', p256dh='test', auth='test'))
            db.session.commit()
        self.assertEqual(self.write('/api/account/settings', {'deadlineReminderMinutes': True}, 'PATCH').status_code, 400)
        now = utc_now() + timedelta(seconds=1)
        deadline = RoomDeadline(room_id=self.room_id, creator_id=1, title='Final handoff', due_at=now + timedelta(days=5))
        db.session.add(deadline)
        db.session.commit()
        self.sign_in(None)

        sent = []
        def send(**request):
            sent.append(request)

        with patch('app.notifications.room_push.utc_now', return_value=now), \
                patch('pywebpush.webpush', side_effect=send):
            output = self.app.test_cli_runner().invoke(args=['dispatch-reminders'])
        self.assertEqual(output.exit_code, 0, output.exception)
        self.assertEqual(db.session.scalars(select(RoomAlert.user_id).where(RoomAlert.kind == 'due')).all(), [2])
        self.assertEqual(len(sent), 1)
        self.assertTrue(sent[0]['subscription_info']['endpoint'].endswith('test-2'))
        self.assertIn(f'view=deadlines&deadline={deadline.id}', json.loads(sent[0]['data'])['url'])
        content=json.loads(sent[0]['data'])
        self.assertEqual(content['title'],'Deadline reminder')
        self.assertIn('Final handoff',content['body'])
        self.assertTrue(content['body'].startswith('Final handoff\nDue:'))
        self.assertNotIn(r'\n',content['body'])
        self.assertTrue(content['body'].endswith('\nTeam'))

        owner_due = deadline.due_at - timedelta(minutes=15)
        for tick, count in [(owner_due - timedelta(seconds=1), 0), (owner_due, 1), (owner_due, 0)]:
            generate_offline_deadlines(now=tick)
            self.assertEqual(deliver_room_push(now=tick, sender=send), count)
        self.assertTrue(sent[-1]['subscription_info']['endpoint'].endswith('test-1'))
        self.assertEqual(sent[-1]['ttl'], 900)

    def test_device_push_is_scoped_and_rate_limited(self):
        import hashlib
        self.app.config.update(VAPID_PRIVATE_KEY='test',VAPID_PUBLIC_KEY='test',VAPID_SUBJECT='mailto:test@example.com')
        self.sign_in(2)
        self.write('/api/account/settings',{'notificationsEnabled':True,'pushEnabled':True},'PATCH')
        endpoint='https://fcm.googleapis.com/fcm/send/device-test'
        db.session.add(PushSubscription(user_id=2,endpoint_hash=hashlib.sha256(endpoint.encode()).hexdigest(),endpoint=endpoint,p256dh='test',auth='test'))
        db.session.commit()
        with patch('pywebpush.webpush') as sender:
            self.assertEqual(self.write('/api/notifications/test',{'endpoint':endpoint}).status_code,200)
            self.assertEqual(self.write('/api/notifications/test',{'endpoint':endpoint}).status_code,429)
            sender.assert_called_once()
        self.sign_in(1)
        self.assertIn(self.write('/api/notifications/test',{'endpoint':endpoint}).status_code,(404,409))

    def test_every_published_message_queues_once_for_each_unmuted_recipient(self):
        from uuid import uuid4
        from app.models import RoomAlertSetting
        self.app.config.update(VAPID_PRIVATE_KEY='test',VAPID_PUBLIC_KEY='test',VAPID_SUBJECT='mailto:test@example.com')
        for uid in (1,2,3,4):
            self.sign_in(uid)
            self.write('/api/account/settings',{'notificationsEnabled':True,'pushEnabled':True},'PATCH')
            db.session.add(PushSubscription(user_id=uid,endpoint_hash=str(uid)*64,
                endpoint=f'https://fcm.googleapis.com/fcm/send/test-{uid}',p256dh='test',auth='test'))
            db.session.commit()
        self.sign_in(1)
        root=f'/api/rooms/{self.room_id}/groups/{self.group_id}/messages'
        body={'body':'Hello everyone','clientId':str(uuid4())}
        first=self.write(root,body)
        self.assertEqual(first.status_code,201,first.json)
        self.assertEqual(self.write(root,body).status_code,201)
        rows=db.session.scalars(select(RoomAlert).where(RoomAlert.event_key==f"message:{first.json['id']}")).all()
        self.assertEqual({(r.user_id,r.kind) for r in rows},{(2,'message'),(4,'message')})
        jobs=db.session.scalars(select(RoomPushDelivery).where(RoomPushDelivery.alert_id.in_([r.id for r in rows]))).all()
        self.assertEqual(len(jobs),2)
        deliveries=[]
        self.assertEqual(deliver_room_push(sender=lambda **kw:deliveries.append(kw)),2)
        from app.models import RoomGroup
        group = db.session.get(RoomGroup,self.group_id)
        for delivery in deliveries:
            content = json.loads(delivery['data'])
            uid = delivery['subscription_info']['endpoint'].rsplit('-', 1)[1]
            self.assertEqual(content['tag'], f'compose-chat-{uid}-{self.room_id}-{group.id}')
            self.assertEqual(content['title'], group.name)
            self.assertEqual(content['body'], 'Owner: Hello everyone')
            self.assertEqual(content['chatMessageId'], first.json['id'])
            self.assertIn(f'&message={first.json["id"]}', content['url'])
        self.sign_in(4)
        self.assertEqual(self.write(self.base+'/notification-preferences',{'muted':True},'PUT').status_code,200)
        self.sign_in(1)
        second=self.write(root,{'body':'@Member next update','mentionIds':[2],'clientId':str(uuid4())})
        self.assertEqual(second.status_code,201,second.json)
        rows=db.session.scalars(select(RoomAlert).where(RoomAlert.event_key==f"message:{second.json['id']}")).all()
        self.assertEqual([(r.user_id,r.kind) for r in rows],[(2,'mention')])
        self.assertEqual(deliver_room_push(sender=lambda **kw:deliveries.append(kw)),1)
        mention = json.loads(deliveries[-1]['data'])
        self.assertEqual(mention['title'], group.name)
        self.assertEqual(mention['body'], 'Owner: Mentioned you: @Member next update')
        self.assertEqual(mention['tag'], f'compose-chat-2-{self.room_id}-{group.id}')

        other = self.write(self.base + '/groups', {'name': 'Programming'})
        self.assertEqual(other.status_code, 201, other.json)
        group_id = other.json['id']
        posted = self.write(f'/api/rooms/{self.room_id}/groups/{group_id}/messages',
                            {'body': 'A long message ' * 20, 'clientId': str(uuid4())})
        self.assertEqual(posted.status_code, 201, posted.json)
        self.assertEqual(deliver_room_push(sender=lambda **kw: deliveries.append(kw)), 1)
        distinct = json.loads(deliveries[-1]['data'])
        self.assertEqual(distinct['title'], 'Programming')
        self.assertNotEqual(distinct['tag'], mention['tag'])
        self.assertLessEqual(len(distinct['preview']), 100)
        self.assertIn(f'group={group_id}', distinct['url'])

        self.sign_in(2)
        notifications = self.client.get('/api/notifications/room-activity').json['notifications']
        chats = {row['chat']['name']: row['chat'] for row in reversed(notifications) if 'chat' in row}
        self.assertEqual(set(chats), {group.name, 'Programming'})
        self.assertEqual(chats[group.name]['sender'], 'Owner')
        self.assertEqual(chats[group.name]['preview'], 'Mentioned you: @Member next update')
        self.assertEqual(chats['Programming']['messageId'], posted.json['id'])
