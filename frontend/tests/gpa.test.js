import test from 'node:test';
import assert from 'node:assert/strict';
import { coursesToCopy, mergeCourses, personalRecord, pointsFor, roomCourse, summarize } from '../src/features/gpa/calculator.js';

const rules = {
    mode: 'linear', maximum: 4, fullAt: 80, deduction: 0.1, zeroBelow: 50,
    bands: [[90, 'A+'], [80, 'A'], [78, 'A-'], [75, 'B+'], [70, 'B'], [68, 'B-'],
        [65, 'C+'], [60, 'C'], [58, 'C-'], [55, 'D+'], [50, 'D'], [0, 'F']]
        .map(([minimum, grade]) => ({ minimum, grade })),
};

test('inclusive grade boundaries, a cap, a floor and fractional marks', () => {
    for (const [mark, grade, points] of [[100, 'A+', 4], [90, 'A+', 4], [80, 'A', 4], [79, 'A-', 3.9],
        [78, 'A-', 3.8], [77.25, 'B+', 3.725], [75, 'B+', 3.5], [70, 'B', 3], [68, 'B-', 2.8],
        [65, 'C+', 2.5], [60, 'C', 2], [58, 'C-', 1.8], [55, 'D+', 1.5], [50, 'D', 1], [49.99, 'F', 0], [0, 'F', 0]]) {
        assert.deepEqual(pointsFor(mark, rules), { grade, points });
    }
    assert.equal(pointsFor(49, { ...rules, zeroBelow: 0 }).points, 0.9);
    const bands = [{ grade: 'Pass', minimum: 60, points: 3.5 }, { grade: 'Fail', minimum: 0, points: 0 }];
    assert.equal(pointsFor(61, { ...rules, mode: 'bands', bands }).points, 3.5);
});

test('CGPA uses all graded credit hours, includes zero and skips blanks', () => {
    const first = [{ semester: 1, credits: 3, mark: 90 }, { semester: 1, credits: 3, mark: null }];
    assert.deepEqual(summarize(first, rules), { graded: 1, credits: 3, weighted: 12, average: 4 });
    assert.equal(summarize([...first, { semester: 2, credits: 1, mark: 70 }], rules).average, 3.75);
    assert.equal(summarize([...first, { semester: 2, credits: 1, mark: 0 }], rules).average, 3);
    assert.equal(summarize([{ mark: null, credits: 1 }], rules).average, null);
    assert.equal(summarize([{ mark: 77.25, credits: 1.5 }], rules).average, 3.73);
});

test('private changes survive new room defaults and retired courses retain marks', () => {
    const shared = [{ id: 'a', credits: 2 }, { id: 'b', credits: 1 }];
    const saved = personalRecord(shared, [{ ...shared[0], mark: 79 }, { id: 'mine', mark: null }], ['b']);
    const next = mergeCourses([{ id: 'a', credits: 3 }, shared[1], { id: 'c' }], saved);
    assert.deepEqual(next, [{ id: 'a', credits: 3, mark: 79 }, { id: 'c', mark: null }, { id: 'mine', mark: null }]);
    assert.deepEqual(mergeCourses([], saved), saved.courses);
});

test('a room draft copies only public fields across semesters and keeps each mark exactly once', () => {
    const room = [{ id: 'a', name: 'Data Structures', credits: 3, semester: 1 }];
    const mine = [
        { ...room[0], mark: 75 },
        { ...room[0], id: 'another', name: ' data   structures ' },
        { id: 'b', name: 'Calculus', credits: 3, semester: 1, mark: 0 },
        { id: 'c', name: 'Data Structures', credits: 2, semester: 2, mark: 95 },
    ];
    const draft = coursesToCopy(room, mine);
    assert.deepEqual(draft, [
        { id: 'b', name: 'Calculus', credits: 3, semester: 1 },
        { id: 'c', name: 'Data Structures', credits: 2, semester: 2 },
    ]);
    draft[0].name = 'Calculus I';
    draft[0].credits = '4';
    const published = [...room, roomCourse(draft[0])];
    assert.equal(mine[2].name, 'Calculus');
    const after = mergeCourses(published, { courses: mine.slice(2), hidden: [] });
    assert.deepEqual(after[1], { ...published[1], credits: 4, mark: 0 });
    assert.equal(after.length, 3);
    assert.equal(after[2].mark, 95);
    assert.deepEqual(coursesToCopy(published, [mine[2]]), []);
});

test('a private course edit persists without marks and can reset to the room definition', () => {
    const room = [{ id: 'a', name: 'Mathematics', credits: 2, semester: 2 }];
    const edited = { ...room[0], name: 'Discrete math', credits: 3, custom: true, mark: null };
    const personal = personalRecord(room, [edited], []);
    assert.deepEqual(mergeCourses(room, personal), [edited]);
    assert.deepEqual(mergeCourses(room, { courses: [], hidden: [] }), [{ ...room[0], mark: null }]);
    const reset = personalRecord(room, [{ ...room[0], mark: 72 }], []);
    assert.deepEqual(mergeCourses(room, reset), [{ ...room[0], mark: 72 }]);
    assert.deepEqual(roomCourse(edited), { id: 'a', name: 'Discrete math', credits: 3, semester: 2 });
});
