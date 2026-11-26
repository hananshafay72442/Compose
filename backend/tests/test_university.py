from unittest.mock import patch
from sqlalchemy import select, func
from test_moellim import MoellimTest
from app.extensions import db
from app.models import RoomDeadline, RoomAlert, RoomMember
from app.moellim.models import UniversityRoomLink, MoodleConnection, UniversityRoomDeadline
from app.moellim.providers import approved_site, CanvasClient
from app.moellim.client import MoodleError

class UniversityTest(MoellimTest):
    def test_room_sharing_permissions_updates_dedup_and_privacy(self):
        self.connect_moodle()
        self.sync([self.item])
        body={'roomId':self.room_id,'course':self.item['course']}
        self.sign_in(2)
        self.assertEqual(self.write('/api/moellim/sharing',body).status_code,403)
        self.sign_in(1)
        self.assertEqual(self.write('/api/moellim/sharing',body).status_code,201)
        self.assertEqual(self.write('/api/moellim/sharing',body).status_code,201)
        self.assertEqual(db.session.scalar(select(func.count()).select_from(RoomDeadline)),1)
        deadline=db.session.scalar(select(RoomDeadline))
        self.assertIn('Moellim',deadline.title)
        self.assertNotIn('Submit your work',deadline.description)
        self.assertEqual(db.session.scalar(select(func.count()).select_from(RoomAlert)),3)
        self.sync([{**self.item,'title':'Changed'}])
        self.assertIn('Changed',db.session.get(RoomDeadline,deadline.id).title)
        self.sign_in(2)
        rows=self.client.get(f'/api/rooms/{self.room_id}/deadlines').json['deadlines']
        self.assertEqual(len(rows),1)
        self.assertNotIn(self.token_value,str(rows))
        self.sign_in(1)
        link=db.session.scalar(select(UniversityRoomLink))
        self.assertEqual(self.write(f'/api/moellim/sharing/{link.id}',{},'DELETE').status_code,200)
        self.sync([{**self.item,'title':'Not shared'}])
        self.assertIn('Changed',db.session.get(RoomDeadline,deadline.id).title)

    def test_provider_allowlist_canvas_auth_and_switch_guard(self):
        with self.assertRaises(MoodleError): approved_site('canvas','http://127.0.0.1')
        with self.assertRaises(MoodleError): approved_site('moodle','https://untrusted.example')
        with patch.object(CanvasClient,'profile',return_value={'userid':5,'fullname':'Canvas Student','username':'student'}):
            result=self.write('/api/moellim/connection',{'provider':'canvas','token':'x'*32})
        self.assertEqual(result.status_code,201)
        self.assertEqual(result.json['provider'],'canvas')
        self.assertNotIn('x'*32,str(result.json))
        self.assertEqual(self.connect_moodle().status_code,409)

    def test_canvas_courses_and_quiz_due_dates_are_normalized(self):
        client=CanvasClient('secret','https://canvas.instructure.com')
        values=[{'id':7,'name':'Student','login_id':'72442'},[{'id':3,'name':'Computing','course_code':'CS'}],[{'id':8,'name':'Quiz','is_quiz_assignment':True,'due_at':'2026-12-01T17:00:00+05:00','description':'<b>Read</b>','html_url':'https://untrusted.example'}]]
        with patch.object(client,'get',side_effect=values):
            rows=client.activities(7)
        self.assertEqual(rows[0]['kind'],'course')
        self.assertEqual(rows[1]['kind'],'quiz')
        self.assertEqual(rows[1]['due_at'].hour,12)
        self.assertEqual(rows[1]['url'],'https://canvas.instructure.com/courses/3/assignments/8')
