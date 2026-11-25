import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { api } from '../../api';
import Modal from '../../components/Modal';
import WorkSourcePicker from '../rooms/WorkSourcePicker';
import { localDateTime } from '../events/eventTime';
import styles from './RoomTasks.module.css';
import CalendarSubscription from './CalendarSubscription';

const statuses = [['todo', 'To do'], ['in_progress', 'In progress'], ['completed', 'Completed']];
const categories = [['task', 'Task'], ['milestone', 'Milestone'], ['assignment', 'Assignment'], ['quiz', 'Quiz']];
const labels = Object.fromEntries(categories);
const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export default function RoomTasks({ room, members, calendar = false }) {
    return calendar ? <RoomCalendar room={room} /> : <TaskBoard room={room} members={members} />;
}

function TaskBoard({ room, members }) {
    const [params, setParams] = useSearchParams();
    const focus = params.get('task');
    const [data, setData] = useState(null);
    const [editor, setEditor] = useState(null);
    const videoNote = Number(params.get('videoNote'));
    const sourceDraft = params.get('create') === '1' && Number.isSafeInteger(videoNote) && videoNote > 0;
    const activeEditor = editor ?? (sourceDraft ? { source: { kind: 'video-note', id: videoNote } } : null);
    const [loadedFocus, setLoadedFocus] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const root = `/room/${room.token}/tasks`;

    const load = useCallback(async (signal, before) => {
        try {
            const result = await api(root + (before ? `?before=${before}` : ''), { signal });
            if (!signal?.aborted) {
                setData(current => ({ ...result, tasks: before ? [...current.tasks, ...result.tasks] : result.tasks }));
                setError('');
            }
        } catch (err) {
            if (!signal?.aborted) setError(err.message);
        }
    }, [root]);

    useEffect(() => {
        const controller = new AbortController();
        const frame = requestAnimationFrame(() => load(controller.signal));
        const timer = setInterval(() => { if (!document.hidden) load(controller.signal); }, 15000);
        return () => { cancelAnimationFrame(frame); controller.abort(); clearInterval(timer); };
    }, [load]);

    useEffect(() => {
        if (!/^\d{1,10}$/.test(focus || '')) return;
        const controller = new AbortController();
        api(`${root}/${focus}`, { signal: controller.signal }).then(item => {
            if (!controller.signal.aborted) setLoadedFocus(item);
        }).catch(() => {});
        return () => controller.abort();
    }, [focus, root]);

    async function update(id, values) {
        setBusy(true);
        try {
            const item = await api(id ? `${root}/${id}` : root, { method: id ? 'PATCH' : 'POST', body: values });
            setData(current => current ? { ...current, tasks: [item, ...current.tasks.filter(task => task.id !== item.id)] } : { tasks: [item] });
            if (String(item.id) === focus) setLoadedFocus(item);
        } finally {
            setBusy(false);
        }
    }

    const tasks = data?.tasks ?? [];
    const shown = loadedFocus && String(loadedFocus.id) === focus && !tasks.some(task => task.id === loadedFocus.id)
        ? [loadedFocus, ...tasks] : tasks;
    const personName = id => members.find(member => member.id === id)?.name || 'Unassigned';
    const report = err => setError(err.message);
    return <section className={styles.page} aria-label="Room tasks">
        <header className={styles.header}><h2>Tasks</h2>
            {!room.archived && <button type="button" className={styles.primary} onClick={() => setEditor({})}>New task</button>}</header>
        {error && <p role="alert">{error}</p>}
        {!data && !error && <p role="status">Loading tasks…</p>}
        <div className={styles.columns}>
            {statuses.map(([status, label]) => <section className={styles.column} key={status} aria-label={label}>
                <h3>{label}</h3>
                {shown.filter(task => task.status === status).map(task => <article className={styles.task} key={task.id} data-focused={String(task.id) === focus}>
                    <div className={styles.meta}><span>{labels[task.category]} · {task.priority} priority</span>
                        {task.dueAt && <time dateTime={task.dueAt}>{dateTime.format(new Date(task.dueAt))}</time>}</div>
                    <h4>{task.title}</h4><p>{personName(task.assigneeId)}</p>
                    {task.description && <p className={styles.description}>{task.description}</p>}
                    {task.source && <Link to={task.source.url}>Source · {task.source.title}</Link>}
                    {task.checklist.map((item, index) => <label key={index} className={styles.check}>
                        <input type="checkbox" checked={item.checked} disabled={!task.canEdit || busy}
                            onChange={event => update(task.id, { checklist: task.checklist.map((entry, i) => i === index ? { ...entry, checked: event.target.checked } : entry) }).catch(report)} />
                        {item.text}
                    </label>)}
                    {task.canEdit && <div className={styles.actions}>
                        <label>Status<select value={task.status} disabled={busy} aria-label={`Status for ${task.title}`}
                            onChange={event => update(task.id, { status: event.target.value }).catch(report)}>
                            {statuses.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                        </select></label>
                        {task.canManage && <button type="button" onClick={() => setEditor(task)}>Edit</button>}
                    </div>}
                </article>)}
            </section>)}
        </div>
        {data?.next && <button type="button" onClick={() => load(undefined, data.next)}>Load older tasks</button>}
        {activeEditor && !room.archived && <TaskEditor task={activeEditor} room={room} members={members}
            onClose={() => {
                setEditor(null);
                if (sourceDraft) setParams(current => { current.delete('create'); current.delete('videoNote'); return current; }, { replace: true });
            }} onSave={values => update(activeEditor.id, values)} onDelete={async () => {
                await api(`${root}/${editor.id}`, { method: 'DELETE' });
                setLoadedFocus(current => current?.id === editor.id ? null : current);
                setData(current => ({ ...current, tasks: current.tasks.filter(task => task.id !== editor.id) }));
            }} />}
    </section>;
}

function TaskEditor({ task, room, members, onSave, onDelete, onClose }) {
    const [source, setSource] = useState(task.source ?? null);
    const [items, setItems] = useState(task.checklist ?? []);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    async function submit(event) {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        const due = fields.get('dueAt');
        setBusy(true);
        setError('');
        try {
            await onSave({ title: fields.get('title').trim(), description: fields.get('description'),
                priority: fields.get('priority'), category: fields.get('category'),
                assigneeId: Number(fields.get('assigneeId')) || null, dueAt: due ? new Date(due).toISOString() : null,
                checklist: items.filter(item => item.text.trim()), source: source ? { kind: source.kind, id: source.id } : null });
            onClose();
        } catch (err) { setError(err.message); }
        finally { setBusy(false); }
    }

    async function remove() {
        if (!window.confirm('Delete this task?')) return;
        setBusy(true);
        try { await onDelete(); onClose(); }
        catch (err) { setError(err.message); }
        finally { setBusy(false); }
    }

    return <Modal title={task.id ? 'Edit task' : 'New task'} busy={busy} onClose={onClose}>
        <form className={styles.form} onSubmit={submit}>
            <label>Title<input name="title" required maxLength={150} defaultValue={task.title} disabled={busy} /></label>
            <label>Details<textarea name="description" rows={3} maxLength={3000} defaultValue={task.description} disabled={busy} /></label>
            <div className={styles.fields}>
                <label>Type<select name="category" aria-label="Type" defaultValue={task.category || 'task'} disabled={busy}>
                    {categories.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </select></label>
                <label>Priority<select name="priority" aria-label="Priority" defaultValue={task.priority || 'medium'} disabled={busy}>
                    <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option>
                </select></label>
                <label>Assign to<select name="assigneeId" defaultValue={task.assigneeId ?? ''} disabled={busy}>
                    <option value="">Unassigned</option>
                    {members.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}
                </select></label>
                <label>Due date and time<input name="dueAt" type="datetime-local" defaultValue={task.dueAt ? localDateTime(task.dueAt) : ''} disabled={busy} /></label>
            </div>
            <fieldset>
                <legend>Checklist</legend>
                {items.map((item, index) => <div className={styles.actions} key={index}>
                    <input aria-label={`Checklist item ${index + 1}`} value={item.text} maxLength={200} disabled={busy}
                        onChange={event => setItems(current => current.map((entry, i) => i === index ? { ...entry, text: event.target.value } : entry))} />
                    <button type="button" disabled={busy} onClick={() => setItems(current => current.filter((_, i) => i !== index))}>Remove</button>
                </div>)}
                <button type="button" disabled={busy || items.length >= 30} onClick={() => setItems(current => [...current, { text: '', checked: false }])}>Add checklist item</button>
            </fieldset>
            <fieldset><legend>Link to room work</legend>
                <WorkSourcePicker token={room.token} value={source} onChange={setSource} disabled={busy} kinds={['message', 'file', 'video-note', 'pin']} />
            </fieldset>
            {error && <p role="alert">{error}</p>}
            <div className={styles.actions}>{task.id && <button type="button" disabled={busy} onClick={remove}>Delete task</button>}
                <button type="submit" className={styles.primary} disabled={busy}>{busy ? 'Saving…' : 'Save task'}</button>
            </div>
        </form>
    </Modal>;
}

function RoomCalendar({ room }) {
    const [month, setMonth] = useState(() => localDateTime(new Date()).slice(0, 7));
    const [state, setState] = useState(null);
    const [selection, setSelection] = useState(null);
    const [syncOpen, setSyncOpen] = useState(false);
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    useEffect(() => {
        const controller = new AbortController();
        const query = new URLSearchParams({month, zone});
        let running = false;
        async function refresh() {
            if (running || controller.signal.aborted) return;
            running = true;
            try {
                const data = await api(`/room/${room.token}/calendar?${query}`, { signal: controller.signal });
                if (!controller.signal.aborted) setState({ month, items: data.items });
            } catch (error) { if (!controller.signal.aborted) setState({ month, error: error.message, items: [] }); }
            finally { running = false; }
        }
        refresh();
        const timer = setInterval(() => { if (!document.hidden) refresh(); }, 15000);
        window.addEventListener('compose:deadlines-changed', refresh);
        return () => { controller.abort(); clearInterval(timer); window.removeEventListener('compose:deadlines-changed', refresh); };
    }, [room.token, month, zone]);

    function move(by) {
        const [year, value] = month.split('-').map(Number);
        setMonth(localDateTime(new Date(year, value - 1 + by, 1)).slice(0, 7));
    }

    const loaded = state?.month === month ? state : null;
    const items = loaded?.items ?? [];
    const byDay = new Map();
    for (const item of items) {
        const day = new Date(item.at).getDate();
        byDay.set(day, [...(byDay.get(day) || []), item]);
    }
    const [year, currentMonth] = month.split('-').map(Number);
    const first = new Date(year, currentMonth - 1, 1);
    const days = new Date(year, currentMonth, 0).getDate();
    const selectedDay = selection?.month === month ? selection.day : null;
    const grouped = new Map();
    for (const item of items) {
        const label = new Date(item.at).toLocaleDateString(undefined, { dateStyle: 'full' });
        grouped.set(label, [...(grouped.get(label) || []), item]);
    }
    const dayItems = byDay.get(selectedDay) || [];
    const dayTitle = selectedDay ? new Date(year, currentMonth - 1, selectedDay).toLocaleDateString(undefined, {dateStyle:'full'}) : '';
    const renderItems = rows => <ul>{rows.map(item => <li key={item.kind + item.id}>
        <Link to={item.url} onClick={() => setSelection(null)}>{item.title}</Link>
        <span>{labels[item.category] || 'Deadline'}{item.completed ? ' · Completed' : ''}</span>
        <time dateTime={item.at}>{new Date(item.at).toLocaleTimeString(undefined, {timeStyle:'short'})}</time>
    </li>)}</ul>;
    return <section className={styles.page} aria-label="Shared calendar">
        <header className={styles.header}><h2>Calendar</h2><div className={styles.actions}>
            <button type="button" onClick={() => setSyncOpen(true)}>Sync with Google Calendar</button>
            <button type="button" aria-label="Previous month" onClick={() => move(-1)}>←</button>
            <label>Month <input type="month" value={month} aria-label="Month" onChange={event => { if (event.target.value) setMonth(event.target.value); }} /></label>
            <button type="button" aria-label="Next month" onClick={() => move(1)}>→</button>
        </div></header>
        <div className={styles.monthGrid} role="group" aria-label="Days of the month">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(day => <span key={day}>{day}</span>)}
            {Array.from({ length: (first.getDay() + 6) % 7 }, (_, index) => <span key={`empty-${index}`} />)}
            {Array.from({ length: days }, (_, index) => {
                const day = index + 1;
                const count = byDay.get(day)?.length ?? 0;
                return <button type="button" key={day} aria-pressed={selectedDay === day}
                    aria-label={`${day} ${first.toLocaleDateString(undefined, { month: 'long' })}, ${count} items`}
                    aria-haspopup="dialog" onClick={() => setSelection({ month, day })}>
                    {day}{count > 0 && <small>{count}</small>}
                </button>;
            })}
        </div>
        {!loaded ? <p role="status">Loading calendar…</p> : loaded.error ? <p role="alert">{loaded.error}</p>
            : !grouped.size ? <p>No deadlines or task due dates this month.</p> : [...grouped.entries()].map(([day, items]) => <section key={day} className={styles.calendarDay}>
                <h3>{day}</h3>{renderItems(items)}
            </section>)}
        {selectedDay && <Modal title={dayTitle} onClose={() => setSelection(null)} focusField={false}>
            <section className={styles.calendarDay}>
                {!loaded ? <p role="status">Loading deadlines…</p> : loaded.error ? <p role="alert">{loaded.error}</p>
                    : !dayItems.length ? <p>No deadlines or task due dates on this day.</p> : renderItems(dayItems)}
            </section>
        </Modal>}
        {syncOpen && <CalendarSubscription room={room} onClose={() => setSyncOpen(false)} />}
    </section>;
}
