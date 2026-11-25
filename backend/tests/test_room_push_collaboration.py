import unittest
from app.extensions import db
from app.models import UserSettings,PushSubscription,RoomPushDelivery
from app.notifications.room_alerts import enqueue
from app.notifications.room_push import deliver_room_push
from sqlalchemy import select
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
