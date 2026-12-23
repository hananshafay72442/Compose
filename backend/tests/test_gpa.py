import unittest
from unittest.mock import patch

import test_messaging as fixtures
from app.extensions import db


class GpaTest(unittest.TestCase):
    setUp = fixtures.MessagingTest.setUp
    tearDown = fixtures.MessagingTest.tearDown
    sign_in = fixtures.MessagingTest.sign_in
    headers = fixtures.MessagingTest.headers
    write = fixtures.MessagingTest.write
    course = dict(id='example', semester=1, name='Algorithms', credits=3)

    def load(self):
        return self.client.get(self.base + '/gpa')

    def save(self, section, **data):
        return self.write(self.base + '/gpa/' + section, data, 'PUT')

    def test_admin_rules_and_private_courses(self):
        shared = self.load().json['shared']
        self.assertEqual(shared['rules']['deduction'], 0.1)
        self.assertEqual(shared['rules']['zeroBelow'], 50)
        self.assertEqual([(b['minimum'], b['grade']) for b in shared['rules']['bands']], [
            (90, 'A+'), (80, 'A'), (78, 'A-'), (75, 'B+'), (70, 'B'), (68, 'B-'),
            (65, 'C+'), (60, 'C'), (58, 'C-'), (55, 'D+'), (50, 'D'), (0, 'F'),
        ])
        shared['courses'] = [self.course]
        self.assertEqual(self.save('shared', **shared).status_code, 200)
        self.assertEqual(self.save('shared', **shared).status_code, 409)
        self.sign_in(2)
        self.assertEqual(self.save('shared', **shared).status_code, 403)
        self.assertEqual(self.load().json['shared']['courses'], [self.course])
        personal = dict(version=0, currentSemester=2, courses=[dict(self.course, id='my-lab', semester=2, mark=0)], hidden=['example'])
        with patch('app.rooms.gpa.socketio.emit') as emit:
            self.assertEqual(self.save('personal', **personal).status_code, 200)
            emit.assert_not_called()
        self.assertEqual(self.save('personal', **personal).status_code, 409)
        self.assertEqual(self.load().json['personal'], dict(personal, version=1))
        self.assertIn('no-store', self.load().headers['Cache-Control'])
        self.sign_in(4)
        self.assertEqual(self.load().json['personal'], dict(version=0, currentSemester=None, courses=[], hidden=[]))
        shared = self.load().json['shared']
        shared['rules']['mode'] = 'bands'
        self.assertEqual(self.save('shared', **shared).status_code, 200)
        self.sign_in(1)
        self.assertEqual(self.load().json['personal']['courses'], [])
        self.assertEqual(self.load().json['shared']['rules']['mode'], 'bands')
        self.sign_in(2)
        self.assertEqual(self.load().json['personal'], dict(personal, version=1))

    def test_current_semester_is_private_and_independent_of_courses(self):
        record = self.load().json['personal']
        self.assertIsNone(record['currentSemester'])
        record['currentSemester'] = 3
        self.assertEqual(self.save('personal', **record).status_code, 200)
        self.assertEqual(self.load().json['personal']['currentSemester'], 3)
        # An older client adding a future course cannot reset the preference.
        self.assertEqual(self.save('personal', version=1, hidden=[],
                                   courses=[dict(self.course, semester=8)]).status_code, 200)
        self.assertEqual(self.load().json['personal']['currentSemester'], 3)
        self.sign_in(2)
        self.assertIsNone(self.load().json['personal']['currentSemester'])

    def test_eight_semesters_and_preservation_of_old_data(self):
        from app.models import MemberGpa, RoomGpa

        shared = self.load().json['shared']
        for term in (0, 9, 20, True, '2', 1.5, None):
            course = dict(self.course, semester=term)
            self.assertEqual(self.save('shared', **dict(shared, courses=[course])).status_code, 400)
            self.assertEqual(self.save('personal', version=0, courses=[course], hidden=[]).status_code, 400)
            self.assertEqual(self.save('shared', **dict(shared, currentSemester=term)).status_code, 400)
            if term is not None:
                self.assertEqual(self.save('personal', version=0, courses=[], hidden=[], currentSemester=term).status_code, 400)
        old = dict(self.course, semester=9)
        db.session.add(RoomGpa(room_id=self.room_id, version=1, rules=shared['rules'], courses=[old]))
        db.session.add(MemberGpa(room_id=self.room_id, user_id=1, version=1, courses=[dict(old, mark=78)], hidden=[]))
        db.session.commit()
        data = self.load().json
        for section in ('shared', 'personal'):
            self.assertEqual(data[section]['courses'], [])
            data[section]['courses'] = [dict(self.course, id='new', semester=8)]
            self.assertEqual(self.save(section, **data[section]).status_code, 200)
        self.assertIn(old, db.session.get(RoomGpa, self.room_id).courses)
        self.assertIn(dict(old, mark=78), db.session.get(MemberGpa, (self.room_id, 1)).courses)

    def test_admin_default_and_personal_edits(self):
        shared = self.load().json['shared']
        self.assertEqual(shared['currentSemester'], 1)
        shared.update(currentSemester=3, courses=[dict(self.course, semester=3)])
        self.sign_in(2)
        self.assertEqual(self.save('shared', **shared).status_code, 403)
        self.sign_in(4)
        with patch('app.rooms.gpa.socketio.emit') as emit:
            saved = self.save('shared', **shared).json
            self.assertEqual(saved, dict(shared, version=1))
            emit.assert_called_once_with('gpa:updated', saved, to=f'workspace:{self.room_id}')
        self.sign_in(2)
        data = self.load().json
        self.assertEqual(data['shared']['currentSemester'], 3)
        self.assertIsNone(data['personal']['currentSemester'])
        mine = dict(self.course, semester=3, name='My algorithms', credits=4, mark=75, custom=True)
        self.assertEqual(self.save('personal', courses=[mine], currentSemester=5, hidden=[], version=0).status_code, 200)
        self.sign_in(1)
        self.assertEqual(self.load().json['shared'], saved)
        self.assertEqual(self.load().json['personal']['courses'], [])
        self.assertEqual(self.save('shared', **dict(saved, currentSemester=4)).status_code, 200)
        self.sign_in(2)
        data = self.load().json
        self.assertEqual(data['personal']['currentSemester'], 5)
        self.assertEqual(data['personal']['courses'], [mine])
        self.assertEqual(self.save('personal', **dict(data['personal'], currentSemester=None)).status_code, 200)
        data = self.load().json
        self.assertIsNone(data['personal']['currentSemester'])
        self.assertEqual(data['shared']['currentSemester'], 4)

    def test_access(self):
        other = self.write('/api/room', {'roomName': 'Work', 'preset': 'project'}).json['token']
        path = f'/api/room/{other}/gpa'
        self.assertEqual(self.client.get(path).status_code, 403)
        self.assertEqual(self.write(path + '/personal', {}, 'PUT').status_code, 403)
        self.assertEqual(self.write(path + '/shared', {}, 'PUT').status_code, 403)
        self.sign_in(3)
        self.assertEqual(self.load().status_code, 404)
        self.assertEqual(self.save('personal').status_code, 404)
        self.sign_in(1)
        room = db.session.get(fixtures.Room, self.room_id)
        room.archived_at = fixtures.utc_now()
        db.session.commit()
        self.assertEqual(self.load().status_code, 200)
        self.assertEqual(self.save('shared').status_code, 403)
        self.assertEqual(self.save('personal').status_code, 403)

    def test_private_records_are_cleaned_up(self):
        from app.models import MemberGpa, RoomGpa

        self.save('shared', **self.load().json['shared'])
        for user in (1, 2):
            self.sign_in(user)
            result = self.save('personal', version=0, courses=[dict(self.course, mark=78)], hidden=[])
            self.assertEqual(result.status_code, 200)
        self.assertEqual(self.write(self.base + '/membership', {}, 'DELETE').status_code, 200)
        self.assertIsNone(db.session.get(MemberGpa, (self.room_id, 2)))
        self.sign_in(1)
        self.assertEqual(self.load().json['personal']['courses'][0]['mark'], 78)
        self.assertEqual(self.write(self.base, {'confirmation': 'DELETE'}, 'DELETE').status_code, 200)
        self.assertIsNone(db.session.get(MemberGpa, (self.room_id, 1)))
        self.assertIsNone(db.session.get(RoomGpa, self.room_id))

    def test_validation(self):
        for change in [dict(mark=101), dict(mark=-1), dict(mark=False), dict(mark=''), dict(credits=0),
                       dict(semester=0), dict(name=' '), dict(id=[])]:
            self.assertEqual(self.save('personal', courses=[dict(self.course, **change)],
                                       version=0, hidden=[]).status_code, 400)
        self.assertEqual(self.save('personal', courses=[], hidden=[], user_id=2, version=0).status_code, 400)
        shared = self.load().json['shared']
        for change in [dict(maximum=0), dict(deduction=-1), dict(zeroBelow=81),
                       dict(bands=[]), dict(bands=[dict(minimum=1, grade='F')])]:
            rules = dict(shared['rules'], **change)
            self.assertEqual(self.save('shared', rules=rules, version=0, courses=[]).status_code, 400)
        for rows in [[self.course, self.course], [dict(self.course, mark=90)]]:
            self.assertEqual(self.save('shared', **dict(shared, courses=rows)).status_code, 400)
