import { useState } from 'react';
import Modal from '../../components/Modal';
import { RoomIcon } from '../rooms/RoomIdentity';
import { api } from '../../api';
import { coursesToCopy, pointsFor, roomCourse } from './calculator';
import s from './Gpa.module.css';

export function SemesterSelect({ value, current, onChange, label = 'Semester' }) {
    return <select className={s.field} aria-label={label} value={value} onChange={e => onChange(Number(e.target.value))}>
        {Array.from({ length: 8 }, (_, i) => <option key={i} value={i + 1}>
            Semester {i + 1}{i + 1 === current ? ' (current)' : ''}
        </option>)}
    </select>;
}

export function RemoveButton({ label, onClick }) {
    return <button type="button" className={s.remove} aria-label={label} title={label} onClick={onClick}>
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
            strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 6h18M9 6V3h6v3M5 6l1 14q0 1 1 1h10q1 0 1-1l1-14M10 10v7m4-7v7" />
        </svg>
    </button>;
}

function Numeric({ value, onChange, label, min = 0, max = 100 }) {
    return <input type="number" inputMode="decimal" className={s.field} aria-label={label} required
        step="0.01" min={min} max={max} value={value} onChange={e => onChange(e.target.value)} />;
}

function CourseFields({ course, change }) {
    const hours = Number(course.credits);
    function adjust(delta) {
        const next = Number((hours + delta).toFixed(2));
        if (next > 0 && next <= 100) change({ credits: next });
    }
    return <>
        <input className={s.field} aria-label="Course name" value={course.name} placeholder="Course name" maxLength={100}
            required pattern=".*\S.*" onChange={e => change({ name: e.target.value })} />
        <div className={s.stepper}>
            <button type="button" aria-label="Decrease credit hours" disabled={hours <= 1} onClick={() => adjust(-1)}>−</button>
            <input type="number" inputMode="decimal" aria-label="Credit hours" required min={Number.isInteger(hours) ? 1 : 0.01}
                step={Number.isInteger(hours) ? 1 : 0.01} max={100} value={course.credits}
                onChange={e => change({ credits: e.target.value })}
                onKeyDown={event => {
                    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
                    event.preventDefault();
                    adjust(event.key === 'ArrowUp' ? 1 : -1);
                }} />
            <button type="button" aria-label="Increase credit hours" disabled={hours > 99} onClick={() => adjust(1)}>+</button>
        </div>
    </>;
}

export function CourseDialog({ semester, original, roomCourse, onClose, onSave, onRemove }) {
    const [course, setCourse] = useState(original ?? { name: '', credits: 3 });
    const editing = Boolean(original);
    function submit(event) {
        event.preventDefault();
        const name = course.name.trim();
        const credits = Number(course.credits);
        const next = { id: original?.id ?? crypto.randomUUID(), semester, name, credits, mark: original?.mark ?? null };
        if (roomCourse && (roomCourse.name !== name || roomCourse.credits !== credits)) next.custom = true;
        onSave(next);
    }
    return <Modal title={`${editing ? 'Edit' : 'Add'} course · Semester ${semester}`} onClose={onClose}>
        <form className={s.form} onSubmit={submit}>
            <p>{editing ? 'These changes apply only to your calculation. Your mark stays the same.' : 'Only you will see this course.'}</p>
            <div className={s.fields}>
                <span>Course name</span><span>Credit hours</span>
                <CourseFields course={course} change={patch => setCourse({ ...course, ...patch })} />
            </div>
            {roomCourse && <button type="button" className={s.pin}
                onClick={() => setCourse(roomCourse)}>Use room name and credits</button>}
            <footer>
                {editing && <RemoveButton label="Remove course" onClick={onRemove} />}
                <button className={s.button} type="button" onClick={onClose}>Cancel</button>
                <button className={s.primary}>{editing ? 'Save changes' : 'Add course'}</button>
            </footer>
        </form>
    </Modal>;
}

function Rules({ rules, change, editable }) {
    const linear = rules.mode === 'linear';
    const fields = [['maximum', 'Maximum GPA'], ['fullAt', 'Full points from'], ['deduction', 'Deduction per mark'], ['zeroBelow', 'Zero points below']];
    function edit(index, patch) {
        change({ bands: rules.bands.map((band, i) => i === index ? { ...band, ...patch } : band) });
    }
    return <>
        {editable ? <>
            <label>Grade points
                <select className={s.field} value={rules.mode} onChange={e => change({ mode: e.target.value })}>
                    <option value="linear">Deduct points per mark</option>
                    <option value="bands">Fixed points per grade</option>
                </select>
            </label>
            <div className={s.ruleFields}>
                {fields.slice(0, linear ? 4 : 1).map(([key, label]) => <label key={key}>{label}
                    <Numeric label={label} value={rules[key]} min={key === 'maximum' ? 0.01 : 0}
                        onChange={value => change({ [key]: value })} />
                </label>)}
            </div>
            {linear && <p>Marks below the full points threshold lose the deduction for each missing mark. Set “Zero points below” to 0 to use the formula throughout.</p>}
        </> : <p>{linear
            ? `${rules.maximum} points from ${rules.fullAt} marks, minus ${rules.deduction} for each mark below that, down to 0.${rules.zeroBelow ? ` Marks below ${rules.zeroBelow} earn 0 points.` : ''}`
            : 'Each letter grade has a fixed point value.'}</p>}
        <div className={s.bands} data-fixed={!linear} data-edit={editable}>
            <span>Grade</span><span>Min. mark</span>{!linear && <span>Points</span>}{editable && <span />}
            {rules.bands.map((band, i) => <div className={s.band} key={band.key}>
                {editable ? <>
                    <input className={s.field} aria-label={`Grade ${i + 1}`} maxLength={8} required value={band.grade}
                        onChange={e => edit(i, { grade: e.target.value })} />
                    <Numeric label={`Minimum mark ${i + 1}`} value={band.minimum} onChange={minimum => edit(i, { minimum })} />
                    {!linear && <Numeric label={`Points ${i + 1}`} value={band.points} max={rules.maximum} onChange={points => edit(i, { points })} />}
                    <RemoveButton label={`Remove grade ${band.grade}`} onClick={() => change({ bands: rules.bands.filter(b => b !== band) })} />
                </> : <><strong>{band.grade}</strong><span>{band.minimum}</span>{!linear && <span>{band.points}</span>}</>}
            </div>)}
        </div>
        {editable && rules.bands.length < 30 && <button type="button" className={s.button}
            onClick={() => change({ bands: [...rules.bands, { key: crypto.randomUUID(), minimum: '', grade: '', points: '' }] })}>
            <RoomIcon name="add" size={16} /> Add grade
        </button>}
        <p>GPA is the sum of points × credit hours divided by graded credit hours. CGPA uses the same calculation across all semesters.</p>
    </>;
}

function RoomCourses({ initial, semester, mine, draft, setDraft, roomTerm, setRoomTerm }) {
    const [imported, setImported] = useState(false);
    const additions = coursesToCopy(initial.courses, mine);
    const terms = imported
        ? [...new Set([semester, ...draft.map(c => c.semester)])].sort((a, b) => a - b)
        : [semester];

    function copy() {
        setDraft([...draft, ...coursesToCopy(draft, additions)]);
        setImported(true);
    }

    return <>
        <div className={s.roomTerm}>
            <div><strong>Room’s current semester</strong><p>Opens by default for members without a personal selection.</p></div>
            <SemesterSelect label="Room’s current semester" value={roomTerm} onChange={setRoomTerm} />
        </div>
        {additions.length > 0 && <div className={s.copyBox}>
            {imported ? <p role="status">Review the draft below. You can edit or remove courses before saving. Your marks stay private.</p>
                : <>
                    <p>Copy courses from all your semesters into this draft. Only names and credit hours will be shared.</p>
                    <button type="button" className={s.button} onClick={copy}>
                        <RoomIcon name="documents" size={17} />Copy my courses
                    </button>
                </>}
        </div>}
        {terms.map(term => {
            const rows = draft.filter(course => course.semester === term);
            return <section className={s.draft} key={term}>
                <h3>Semester {term}</h3>
                {rows.length > 0 && <div className={s.fields} data-remove="true">
                    <span>Course name</span><span>Credits</span><span />
                    {rows.map(course => <div className={s.band} key={course.id}>
                        <CourseFields course={course} change={patch => setDraft(draft.map(c => c === course ? { ...c, ...patch } : c))} />
                        <RemoveButton label={`Remove ${course.name} from draft`} onClick={() => setDraft(draft.filter(c => c !== course))} />
                    </div>)}
                </div>}
                <button type="button" className={s.button} onClick={() => setDraft([...draft,
                    { id: crypto.randomUUID(), semester: term, name: '', credits: 3 }])}><RoomIcon name="add" size={16} /> Add room course</button>
            </section>;
        })}
    </>;
}

export function SharedDialog({ kind, editable, semester, root, shared, mine, onClose, onSave }) {
    const [initial] = useState(shared);
    const [courses, setCourses] = useState(shared.courses);
    const [roomTerm, setRoomTerm] = useState(shared.currentSemester);
    const [rules, setRules] = useState(() => ({
        ...shared.rules,
        bands: shared.rules.bands.map((band, key) => ({
            ...band, key, points: Number(pointsFor(band.minimum, shared.rules).points.toFixed(2)),
        })),
    }));
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const grading = kind === 'rules';

    async function submit(event) {
        event.preventDefault();
        const body = { ...initial };
        if (grading) {
            body.rules = {
                mode: rules.mode, maximum: Number(rules.maximum), deduction: Number(rules.deduction),
                fullAt: Number(rules.fullAt), zeroBelow: Number(rules.zeroBelow),
                bands: rules.bands.map(b => ({ grade: b.grade, minimum: Number(b.minimum), points: Number(b.points) })),
            };
        } else {
            body.currentSemester = roomTerm;
            body.courses = courses.map(roomCourse);
        }
        setBusy(true);
        setError('');
        try {
            onSave(await api(root + '/shared', { method: 'PUT', body }));
        } catch (err) {
            setError(err.message);
            setBusy(false);
        }
    }

    return <Modal title={grading ? 'Grading rules' : 'Room courses'}
        busy={busy} focusField={false} onClose={onClose}>
        <form className={s.form} onSubmit={submit}>
            {grading ? <>
                {editable && <p>Changes apply to everyone in this room across all semesters.</p>}
                <Rules rules={rules} change={patch => setRules({ ...rules, ...patch })} editable={editable} />
            </> : <RoomCourses initial={initial} semester={semester} mine={mine} draft={courses} setDraft={setCourses}
                roomTerm={roomTerm} setRoomTerm={setRoomTerm} />}
            {error && <p className={s.error} role="alert">{error}</p>}
            {editable && <footer>
                <button type="button" disabled={busy} className={s.button} onClick={onClose}>Cancel</button>
                <button className={s.primary} disabled={busy}>{busy ? 'Saving…' : 'Save for room'}</button>
            </footer>}
        </form>
    </Modal>;
}
