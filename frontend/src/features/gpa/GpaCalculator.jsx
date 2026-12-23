import { useEffect, useState } from 'react';
import { api } from '../../api';
import Modal from '../../components/Modal';
import RoomDataError from '../rooms/RoomDataError';
import { RoomIcon } from '../rooms/RoomIdentity';
import RoomViewLoading from '../rooms/RoomViewLoading';
import { CourseDialog, RemoveButton, SemesterSelect, SharedDialog } from './GpaDialogs';
import { mergeCourses, personalRecord, pointsFor, summarize } from './calculator';
import usePersonalRecord from './usePersonalRecord';
import s from './Gpa.module.css';

function Result({ courses, rules, cumulative }) {
    const { average, graded, credits } = summarize(courses, rules);
    const total = Number(courses.reduce((sum, course) => sum + course.credits, 0).toFixed(2));
    return <section className={s.summary} aria-live="polite">
        <div className={s.score}>
            <span>{cumulative ? 'Cumulative GPA' : 'Semester GPA'}</span>
            {average === null
                ? <div className={s.pending}>{courses.length ? 'No marks yet' : 'No courses yet'}</div>
                : <div className={s.average}><strong>{average.toFixed(2)}</strong><span>of {rules.maximum.toFixed(2)}</span></div>}
        </div>
        <dl className={s.metrics}>
            <div>
                <dt><RoomIcon name="tasks" size={17} />Graded courses</dt>
                <dd>{graded} <span>/ {courses.length}</span></dd>
            </div>
            <div>
                <dt><RoomIcon name="library" size={17} />Graded credits</dt>
                <dd>{credits} <span>/ {total}</span></dd>
            </div>
        </dl>
    </section>;
}

function SaveStatus({ status }) {
    return <span className={s.saveStatus} role="status">{status}</span>;
}

function SemesterList({ courses, rules, choose, status }) {
    const terms = [...new Set(courses.map(course => course.semester))].sort((a, b) => a - b);
    return <section className={s.panel}>
        <div className={s.bar}><h2>By semester</h2><SaveStatus status={status} /></div>
        {!terms.length && <p className={s.empty}>Add courses in Semester GPA to get started.</p>}
        {terms.map(term => {
            const rows = courses.filter(c => c.semester === term);
            const { average, credits, graded } = summarize(rows, rules);
            return <button key={term} className={s.term} onClick={() => choose(term)}>
                <span>Semester {term}<small>{graded} of {rows.length} graded · {credits} credits</small></span>
                <span className={s.track}><span style={{ width: (average ?? 0) / rules.maximum * 100 + '%' }} /></span>
                <strong>{average?.toFixed(2) ?? '—'}</strong><RoomIcon name="forward" size={16} />
            </button>;
        })}
    </section>;
}

function CourseRow({ course, rules, readOnly, onMark, onEdit, onRemove, flush }) {
    const [draft, setDraft] = useState(null);
    const [invalid, setInvalid] = useState(false);
    const result = course.mark == null ? null : pointsFor(course.mark, rules);
    function input(event) {
        const value = event.target.value;
        const valid = /^\d{0,3}(?:\.\d{0,2})?$/.test(value) && Number(value) <= 100;
        setInvalid(!valid);
        if (!valid) return;
        setDraft(value);
        onMark(value === '' ? null : Number(value));
    }
    return <div className={s.row}>
        <div className={s.course}>{course.name}<small>{course.credits} credit {course.credits === 1 ? 'hour' : 'hours'}</small></div>
        <span className={s.hours}>{course.credits}</span>
        <div>
            <input className={s.field} aria-label={`${course.name} marks out of 100`} inputMode="decimal"
                placeholder="—" disabled={readOnly} aria-invalid={invalid} value={draft ?? course.mark ?? ''}
                onChange={input} onBlur={() => { setDraft(null); setInvalid(false); flush(); }} />
            {invalid && <small role="alert" className={s.error}>Enter 0–100</small>}
        </div>
        <div className={s.outcome}>
            <span className={s.grade}>{result?.grade ?? '—'}</span>
            {result && <small>{result.points.toFixed(2)} pts</small>}
        </div>
        <span className={s.points}>{result?.points.toFixed(2) ?? '—'}</span>
        {!readOnly && <div className={s.actions}>
            <button type="button" className={s.edit} aria-label={`Edit ${course.name}`} title="Edit course" onClick={onEdit}>
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                    strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="m15 5 4 4m-16 12 5-1L21 7a2 2 0 0 0 0-3l-1-1a2 2 0 0 0-3 0L4 16z" />
                </svg>
            </button>
            <RemoveButton label={`Remove ${course.name}`} onClick={onRemove} />
        </div>}
    </div>;
}

function Calculator({ initial, room, admin, root, update }) {
    const [saved, setSaved] = useState(initial.shared);
    const shared = update?.version > saved.version ? update : saved;
    const { rules } = shared;
    const { personal, change, flush, status, error } = usePersonalRecord(root, initial.personal);
    const courses = mergeCourses(shared.courses, personal);
    const currentSemester = personal.currentSemester ?? shared.currentSemester;
    const [selection, setSemester] = useState(null);
    const semester = selection ?? currentSemester;
    const [cumulative, setCumulative] = useState(false);
    const [dialog, setDialog] = useState(null);
    const current = courses.filter(c => c.semester === semester);
    const hidden = shared.courses.filter(c => c.semester === semester && personal.hidden.includes(c.id));
    const readOnly = room.archived || room.suspended;
    const manage = admin && !readOnly;
    const close = () => setDialog(null);
    const followRoom = personal.currentSemester != null &&
        (semester === currentSemester || semester === shared.currentSemester);
    const showDefault = !cumulative && !readOnly && (semester !== currentSemester || followRoom);
    const courseActions = !readOnly && <>
        {manage && <button className={s.button} onClick={() => setDialog('room')}>Room courses</button>}
        <button className={s.primary} onClick={() => setDialog({ addTo: semester })}><RoomIcon name="add" size={16} />Add course</button>
    </>;

    function setDefault() {
        setSemester(null);
        change({ ...personal, currentSemester: followRoom ? null : semester }, true);
    }

    function edit(next, hiddenIds = personal.hidden, immediate = true) {
        change({ ...personalRecord(shared.courses, next, hiddenIds), currentSemester: personal.currentSemester }, immediate);
    }
    function remove(course) {
        edit(courses.filter(c => c.id !== course.id), [...personal.hidden, course.id]);
        close();
    }

    return <section className={s.page} aria-label="GPA calculator">
        <div className={s.toolbar}>
            <div className={s.toggle} role="group" aria-label="Calculation">
                <button aria-pressed={!cumulative} aria-label="Semester GPA" onClick={() => setCumulative(false)}>
                    <span className={s.longLabel}>Semester </span>GPA
                </button>
                <button aria-pressed={cumulative} onClick={() => setCumulative(true)}>CGPA</button>
            </div>
            {!cumulative && <SemesterSelect value={semester} current={currentSemester} onChange={setSemester} />}
            <button className={s.button + ' ' + s.rulesButton} aria-label="Grading rules" title="Grading rules"
                onClick={() => setDialog('rules')}><RoomIcon name="grading" size={20} /></button>
        </div>
        <Result courses={cumulative ? courses : current} rules={rules} cumulative={cumulative} />
        {showDefault && <div className={s.note}>
            <button className={s.pin} onClick={setDefault}
                title={followRoom ? `Follow the room’s semester (Semester ${shared.currentSemester})` : `Open Semester ${semester} by default for me`}>
                <RoomIcon name="pin" size={16} />{followRoom ? `Use room default (${shared.currentSemester})` : 'Set as current'}
            </button>
        </div>}
        {error && <p role="alert" className={s.error}>{error.message} {error.status === 409
            ? <button className={s.button} onClick={() => window.location.reload()}>Reload</button>
            : <button className={s.button} onClick={flush}>Retry</button>}</p>}
        {cumulative ? <SemesterList courses={courses} rules={rules} status={status} choose={term => { setSemester(term); setCumulative(false); }} />
            : <section className={s.panel}>
                <div className={s.bar}>
                    <h2>My courses</h2>
                    <SaveStatus status={status} />
                    {!readOnly && <div className={s.desktopActions}>{courseActions}</div>}
                </div>
                {current.length ? <>
                    <div className={s.row + ' ' + s.labels}>
                        <span>Course</span><span className={s.hours}>Credits</span><span>Marks / 100</span><span>Grade</span>
                        <span className={s.points}>Points</span>
                    </div>
                    {current.map(course => <CourseRow key={course.id} course={course} rules={rules} readOnly={readOnly}
                        onMark={mark => edit(courses.map(c => c.id === course.id ? { ...c, mark } : c), personal.hidden, false)}
                        onEdit={() => setDialog({ edit: course })} onRemove={() => setDialog({ course })} flush={flush} />)}
                </> : <div className={s.empty}>
                    <RoomIcon name="library" size={26} />
                    <h3>No courses in Semester {semester}</h3>
                    {!readOnly && <p>Add a course for yourself{manage ? ' or use Room courses to set up this semester for everyone' : ' to start calculating your GPA'}.</p>}
                </div>}
                {!readOnly && hidden.length > 0 && <details className={s.hidden}>
                    <summary>Removed room courses ({hidden.length})</summary>
                    {hidden.map(course => <div key={course.id}>
                        <span>{course.name} · {course.credits} credits</span>
                        <button className={s.button} onClick={() => edit(courses, personal.hidden.filter(id => id !== course.id))}>Restore</button>
                    </div>)}
                </details>}
                {!readOnly && <div className={s.mobileActions}>{courseActions}</div>}
            </section>}
        {(dialog?.addTo || dialog?.edit) && !readOnly && <CourseDialog semester={dialog.edit?.semester ?? dialog.addTo}
            original={dialog.edit} roomCourse={shared.courses.find(c => c.id === dialog.edit?.id)}
            onClose={close} onRemove={() => setDialog({ course: dialog.edit })}
            onSave={course => {
                edit(dialog.edit ? courses.map(c => c.id === course.id ? course : c) : [...courses, course]);
                close();
            }} />}
        {(dialog === 'rules' || (dialog === 'room' && manage)) && <SharedDialog kind={dialog} editable={manage} semester={semester}
            root={root} shared={shared} mine={courses} onClose={close} onSave={value => { setSaved(value); close(); }} />}
        {dialog?.course && !readOnly && <Modal title="Remove course?" onClose={close}>
            <div className={s.form}>
                <p>This removes <strong>{dialog.course.name}</strong> and its mark from your calculation only.</p>
                <footer><button className={s.button} onClick={close}>Cancel</button>
                    <button className={s.danger} onClick={() => remove(dialog.course)}>Remove course</button></footer>
            </div>
        </Modal>}
    </section>;
}

export default function GpaCalculator(props) {
    const root = '/room/' + props.room.token + '/gpa';
    const [initial, setInitial] = useState(null);
    const [error, setError] = useState(null);
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
        const controller = new AbortController();
        api(root, { signal: controller.signal }).then(data => {
            if (!controller.signal.aborted) setInitial(data);
        }).catch(err => { if (!controller.signal.aborted) setError(err); });
        return () => controller.abort();
    }, [root, attempt]);
    if (error) return <RoomDataError error={error} retry={() => { setError(null); setAttempt(attempt + 1); }} />;
    if (!initial) return <RoomViewLoading view="gpa" />;
    return <Calculator {...props} root={root} initial={initial} />;
}
