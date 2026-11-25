import unittest
from datetime import date
import test_messaging as fixtures
from app.rooms.pulse import streaks

class DocumentsPulseTest(unittest.TestCase):
    setUp=fixtures.MessagingTest.setUp
    tearDown=fixtures.MessagingTest.tearDown
    sign_in=fixtures.MessagingTest.sign_in
    headers=fixtures.MessagingTest.headers
    write=fixtures.MessagingTest.write

    def test_document_edits_checkpoint_and_room_privacy(self):
        response=self.write(self.base+'/documents',{'title':'Project report','template':'blank'})
        self.assertEqual(response.status_code,201,response.json)
        doc=response.json
        path=self.base+'/documents/'+str(doc['id'])
        block=doc['blocks'][0]
        updated=self.write(path,{'action':'edit','blockId':block['id'],'version':block['version'],'text':'Shared research'},'PATCH')
        self.assertEqual(updated.status_code,200,updated.json)
        stale=self.write(path,{'action':'edit','blockId':block['id'],'version':block['version'],'text':'Stale edit'},'PATCH')
        self.assertEqual(stale.status_code,409)
        saved=updated.json
        self.assertEqual(self.write(path+'/checkpoints',{'name':'Initial research','revision':saved['revision']}).status_code,200)
        current=saved['blocks'][0]
        changed=self.write(path,{'action':'edit','blockId':current['id'],'version':current['version'],'text':'Second edit'},'PATCH')
        self.assertEqual(changed.status_code,200,changed.json)
        self.assertEqual(self.client.get(self.base+'/pulse?kind=document').json['total'],1)
        self.sign_in(2)
        self.assertEqual(self.client.get(path).status_code,200)
        self.assertEqual(self.write(path+'/comments',{'blockId':block['id'],'quote':'Second edit','body':'Please review'}).status_code,200)
        self.sign_in(3)
        self.assertEqual(self.client.get(path).status_code,404)
        self.assertEqual(self.client.get(self.base+'/pulse').status_code,404)

    def test_streaks_use_distinct_local_days(self):
        days={date(2026,1,1),date(2026,1,2),date(2026,1,4),date(2026,1,5)}
        self.assertEqual(streaks(days,date(2026,1,6)),(2,2))
        self.assertEqual(streaks(days,date(2026,1,8)),(0,2))
