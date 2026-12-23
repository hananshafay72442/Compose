"""University calculator. Only shared course definitions can reach other members."""
import re

from flask import jsonify

from . import rooms_bp
from .permissions import RoomAccessError, require_admin, require_room
from .workspace_routes import payload
from ..extensions import db, socketio
from ..models import MemberGpa, RoomGpa


SEMESTERS = 8

DEFAULT_RULES = {
    'mode': 'linear', 'maximum': 4, 'fullAt': 80, 'deduction': 0.1, 'zeroBelow': 50,
    'bands': [
        {'minimum': mark, 'grade': grade, 'points': points}
        for mark, grade, points in (
            (90, 'A+', 4), (80, 'A', 4), (78, 'A-', 3.8), (75, 'B+', 3.5), (70, 'B', 3), (68, 'B-', 2.8),
            (65, 'C+', 2.5), (60, 'C', 2), (58, 'C-', 1.8), (55, 'D+', 1.5), (50, 'D', 1), (0, 'F', 0)
        )
    ],
}


def university(token):
    room, member, role = require_room(token=token)
    if room.preset != 'university':
        raise RoomAccessError('The GPA calculator is only available in university rooms.', 403)
    return room.id, member.user_id, role


def check(condition, message='Invalid calculator data.'):
    if not condition:
        raise RoomAccessError(message)


def number(value, low, high, field):
    check(type(value) in (int, float) and low <= value <= high and round(value, 2) == value,
          f'{field} must be between {low} and {high} with up to two decimal places.')
    return value


def validate_rules(data):
    check(isinstance(data, dict) and data.get('mode') in ('linear', 'bands'), 'Choose a grading method.')
    maximum = number(data.get('maximum'), 0.01, 100, 'Maximum GPA')
    full = number(data.get('fullAt'), 0, 100, 'Full points threshold')
    step = number(data.get('deduction'), 0, 100, 'Deduction')
    cutoff = number(data.get('zeroBelow'), 0, full, 'Zero points threshold')
    bands = data.get('bands')
    check(isinstance(bands, list) and 1 <= len(bands) <= 30, 'Use between 1 and 30 letter grades.')
    cleaned = []
    for band in bands:
        check(isinstance(band, dict))
        grade = band.get('grade')
        check(isinstance(grade, str) and 1 <= len(grade.strip()) <= 8, 'Enter a grade of 1–8 characters.')
        mark = number(band.get('minimum'), 0, 100, 'Minimum mark')
        points = number(band.get('points'), 0, maximum, 'Grade points') if data['mode'] == 'bands' else 0
        cleaned.append({'minimum': mark, 'grade': grade.strip(), 'points': points})
    cleaned.sort(key=lambda band: -band['minimum'])
    check(cleaned[-1]['minimum'] == 0, 'The lowest grade must start at 0.')
    check(len({b['minimum'] for b in cleaned}) == len(cleaned), 'Each grade needs a different minimum mark.')
    return {'mode': data['mode'], 'maximum': maximum, 'fullAt': full, 'deduction': step,
            'zeroBelow': cutoff, 'bands': cleaned}


def valid_id(value):
    return isinstance(value, str) and re.fullmatch(r'[a-zA-Z0-9_-]{1,48}', value)


def semester(value):
    check(type(value) is int and 1 <= value <= SEMESTERS, f'Choose a semester from 1 to {SEMESTERS}.')
    return value


def active_courses(row):
    return [course for course in row.courses if course['semester'] <= SEMESTERS] if row else []


def validate_courses(rows, *, private, previous):
    # Preserve data saved when the selector allowed up to 20 semesters.
    archived = [course for course in previous or [] if course['semester'] > SEMESTERS]
    check(isinstance(rows, list) and len(rows) + len(archived) <= (600 if private else 300), 'Too many courses.')
    cleaned, seen = [], {course['id'] for course in archived}
    for row in rows:
        check(isinstance(row, dict))
        key, name, term = row.get('id'), row.get('name'), row.get('semester')
        check(valid_id(key) and key not in seen, 'Invalid or duplicate course ID.')
        seen.add(key)
        check(isinstance(name, str) and 1 <= len(name.strip()) <= 100, 'Enter a course name of 1–100 characters.')
        course = {'id': key, 'name': name.strip(), 'semester': semester(term),
                  'credits': number(row.get('credits'), 0.01, 100, 'Credit hours')}
        if private:
            if row.get('custom') is True:
                course['custom'] = True
            mark = row.get('mark')
            course['mark'] = None if mark is None else number(mark, 0, 100, 'Marks')
        else:
            check(set(row) == {'id', 'name', 'credits', 'semester'}, 'Room courses can only include course details.')
        cleaned.append(course)
    return cleaned + archived


def next_version(row, data):
    version = row.version if row else 0
    if type(data.get('version')) is not int or data['version'] != version:
        raise RoomAccessError('Another session saved changes. Reload the calculator before editing again.', 409)
    return version + 1


def shared_record(row):
    if row is None:
        return {'version': 0, 'courses': [], 'rules': DEFAULT_RULES, 'currentSemester': 1}
    return {'version': row.version, 'courses': active_courses(row), 'rules': row.rules,
            'currentSemester': row.current_semester}


@rooms_bp.get('/<token>/gpa')
def calculator(token):
    room_id, user_id, _ = university(token)
    shared = db.session.get(RoomGpa, room_id)
    mine = db.session.get(MemberGpa, (room_id, user_id))
    response = jsonify(
        shared=shared_record(shared),
        personal={'version': mine.version if mine else 0, 'courses': active_courses(mine),
                  'hidden': mine.hidden if mine else [], 'currentSemester': mine.current_semester if mine else None},
    )
    response.headers['Cache-Control'] = 'private, no-store'
    return response


@rooms_bp.put('/<token>/gpa/shared')
def set_shared_gpa(token):
    room_id, _, role = university(token)
    require_admin(role)
    data = payload()
    row = db.session.get(RoomGpa, room_id, with_for_update=True)
    version = next_version(row, data)
    if row is None:
        row = RoomGpa(room_id=room_id, current_semester=1)
        db.session.add(row)
    row.current_semester = semester(data.get('currentSemester', row.current_semester))
    # Saving courses or a semester alone must leave the grading table intact.
    previous_rules = row.rules or DEFAULT_RULES
    row.rules = previous_rules if data.get('rules') == previous_rules else validate_rules(data.get('rules'))
    row.courses = validate_courses(data.get('courses'), private=False, previous=row.courses)
    row.version = version
    result = shared_record(row)
    db.session.commit()
    socketio.emit('gpa:updated', result, to=f'workspace:{room_id}')
    return result


@rooms_bp.put('/<token>/gpa/personal')
def set_personal_gpa(token):
    room_id, user_id, _ = university(token)
    data = payload()
    check(set(data) - {'currentSemester'} == {'courses', 'hidden', 'version'})
    row = db.session.get(MemberGpa, (room_id, user_id), with_for_update=True)
    version = next_version(row, data)
    hidden = data['hidden']
    check(isinstance(hidden, list) and len(hidden) <= 300 and all(valid_id(key) for key in hidden))
    current = data.get('currentSemester', row.current_semester if row else None)
    courses = validate_courses(data['courses'], private=True, previous=row.courses if row else None)
    if row is None:
        row = MemberGpa(room_id=room_id, user_id=user_id)
        db.session.add(row)
    row.current_semester = semester(current) if current is not None else None
    row.version, row.courses, row.hidden = version, courses, hidden
    db.session.commit()
    return {'version': version}
