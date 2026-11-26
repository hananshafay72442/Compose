import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { api } from '../../api';
import { useAccount } from '../account/AccountContext';
import { localDateTime, timeZone } from '../events/eventTime';
import styles from './Deadlines.module.css';
import Modal from '../../components/Modal';
import Skeleton from '../../components/Skeleton';
import DeadlineIllustration from './DeadlineIllustration';
import { deadlineTime } from './deadlinePresentation';

export default function DeadlinesPanel({ roomId, compact = false, onViewAll, readOnly = false, startCreating = false, embedded = false }) {
    const [params] = useSearchParams();
    const focusedId = params.get('deadline');
    const [focused, setFocused] = useState(null);
    const [selectedRoom, setSelectedRoom] = useState('');
    const [source, setSource] = useState('all');
    const [roomChoices, setRoomChoices] = useState([]);
    const global = roomId == null;
    const { settings } = useAccount();
    const [state, setState] = useState({ key: '', data: null });
    const [completed, setCompleted] = useState(false);
    const [error, setError] = useState('');
    const [editor, setEditor] = useState(() => startCreating && !readOnly ? {} : null);
    const [values, setValues] = useState({ title: '', description: '', dueAt: '', roomId: '' });
    const [busy, setBusy] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const revision = useRef(0);
    const pending = useRef(false);
    const limit = compact ? 3 : 50;
    const root = global ? '/dashboard/deadlines' : `/rooms/${roomId}/deadlines`;
    const filter = global ? `&source=${source}${selectedRoom ? `&roomId=${encodeURIComponent(selectedRoom)}` : ''}` : '';
    const key = `${root}:${completed}:${limit}:${filter}`;
    const data = state.key === key ? state.data : null;

    const load = useCallback(async (offset = 0, append = false) => {
        const version = ++revision.current;
        try {
            const result = await api(`${root}?completed=${completed}&limit=${limit}&offset=${offset}${filter}`);
            if (version !== revision.current) return;
            const receivedAt = Date.now();
            if (global && result.rooms) setRoomChoices(result.rooms);
            setState(previous => ({ key, receivedAt, data: append && previous.key === key && previous.data ? {
                ...result, deadlines: [...previous.data.deadlines, ...result.deadlines],
            } : result }));
            setError('');
        } catch (err) {
            if (version === revision.current) setError(err.message || 'Could not load deadlines.');
        }
    }, [root, completed, limit, key, filter, global]);

    useEffect(() => {
        const frame = requestAnimationFrame(() => load());
        const refresh = () => { if (!document.hidden && !pending.current) load(); };
        const timer = setInterval(refresh, 30000);
        document.addEventListener('visibilitychange', refresh);
        return () => {
            cancelAnimationFrame(frame);
            revision.current += 1;
            clearInterval(timer);
            document.removeEventListener('visibilitychange', refresh);
        };
    }, [load]);

    useEffect(() => {
        if (global || compact || !/^\d{1,10}$/.test(focusedId || '')) return;
        const controller = new AbortController();
        api(`${root}/${focusedId}`, { signal: controller.signal }).then(item => {
            if (!controller.signal.aborted) setFocused(item);
        }).catch(err => { if (!controller.signal.aborted) setError(err.message); });
        return () => controller.abort();
    }, [compact, focusedId, root, global]);

    function openEditor(row = {}) {
        setValues({ title: row.title || '', description: row.description || '',
            dueAt: row.dueAt ? localDateTime(row.dueAt) : '', roomId: String(row.roomId || selectedRoom || data?.rooms?.find(r => r.canCreate)?.id || roomId || '') });
        setEditor(row);
        setError('');
    }

    function change(event) {
        const { name, value } = event.target;
        setValues(previous => ({ ...previous, [name]: value }));
    }

    async function mutate(path, method, body) {
        if (pending.current) return false;
        pending.current = true;
        revision.current += 1;
        setBusy(true);
        setError('');
        try {
            const result = await api(path, { method, body });
            if (focused && path.endsWith(`/${focused.id}`)) setFocused(method === 'DELETE' ? null : result);
            await load();
            setEditor(null);
            window.dispatchEvent(new Event('compose:deadlines-changed'));
            return true;
        } catch (err) {
            setError(err.message || 'Could not update the deadline.');
            return false;
        } finally {
            pending.current = false;
            setBusy(false);
        }
    }

    async function submit(event) {
        event.preventDefault();
        const title = values.title.trim();
        if (!title) { setError('A deadline title is required.'); return; }
        const body = { title, description: values.description.trim() };
        if (!editor.id || values.dueAt !== localDateTime(editor.dueAt)) {
            const due = new Date(values.dueAt);
            if (!Number.isFinite(due.getTime()) || due <= new Date()) {
                setError('Choose a due date and time in the future.'); return;
            }
            body.dueAt = due.toISOString();
        }
        const isNew = !editor.id;
        const targetRoom = global ? (editor.roomId || values.roomId) : roomId;
        if (!targetRoom) { setError('Choose a room.'); return; }
        const target = `/rooms/${targetRoom}/deadlines`;
        const saved = await mutate(editor.id ? `${target}/${editor.id}` : target, editor.id ? 'PATCH' : 'POST', body);
        if (saved && isNew && completed) setCompleted(false);
    }

    async function remove(row) {
        if (window.confirm(`Delete deadline “${row.title}”?`)) await mutate(`/rooms/${row.roomId || roomId}/deadlines/${row.id}`, 'DELETE');
    }

    async function more() {
        setLoadingMore(true);
        await load(data.nextOffset, true);
        setLoadingMore(false);
    }

    const zone = settings?.timezone || timeZone();
    const rows = data?.deadlines || [];
    const linked = !compact && String(focused?.id) === focusedId ? focused : null;
    const displayed = linked ? [rows.find(row => row.id === linked.id) || linked, ...rows.filter(row => row.id !== linked.id)] : rows;
    return <section className={`${styles.panel} ${compact ? styles.compact : ''} ${global && !compact ? styles.globalPanel : ''}`} aria-label="Deadlines">
        <div className={`${styles.heading} ${global && !compact ? styles.pageHeading : ''}`}>
            <div>
                {global && !compact && <span className={styles.eyebrow}>Your work, on time</span>}
                {compact || embedded ? <h2>Deadlines</h2> : <h1>Deadlines</h1>}
                {!compact && <p>{global ? 'A clear view of what’s due, wherever the work happens.' : 'All deadlines automatically appear in their room calendar.'}</p>}
            </div>
            {global && !compact && <DeadlineIllustration />}
            <div className={styles.headingActions}>
                <button type="button" className={styles.addButton} disabled={readOnly || !data?.canCreate || busy}
                    aria-haspopup="dialog" aria-expanded={Boolean(editor)} aria-controls={`deadline-dialog-${roomId}`}
                    onClick={() => openEditor()}>{compact ? '+ Deadline' : '+ New deadline'}</button>
                {compact && onViewAll && <button type="button" className={styles.textButton}
                    onClick={onViewAll}>View all <span aria-hidden="true">→</span></button>}
            </div>
        </div>

        {!compact && <div className={styles.toolbar}>
            <div className={styles.tabs} aria-label="Deadline status">
                <button type="button" aria-pressed={!completed} disabled={busy || loadingMore}
                    onClick={() => { setEditor(null); setError(''); setCompleted(false); }}>Active</button>
                <button type="button" aria-pressed={completed} disabled={busy || loadingMore}
                    onClick={() => { setEditor(null); setError(''); setCompleted(true); }}>Completed</button>
            </div>
            {global && <label className={styles.roomFilter}>Source<select aria-label="Deadline source" value={source} disabled={busy || loadingMore} onChange={event => { setSource(event.target.value); setSelectedRoom(''); }}>
                <option value="all">All sources</option><option value="moellim">University</option><option value="room">Rooms</option>
            </select></label>}
            {global && source !== 'moellim' && <label className={styles.roomFilter}>Room<select value={selectedRoom} disabled={busy || loadingMore} onChange={e => {setSelectedRoom(e.target.value); setEditor(null); setError('');}}><option value="">All rooms</option>{roomChoices.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>}
            {!global && <Link className={styles.calendarLink} to="?view=calendar">Calendar</Link>}
            <Link className={styles.zone} to="/dashboard/settings" title="Change your display time zone">Times in {zone.replaceAll('_', ' ')}</Link>
        </div>}
        {global && completed && <p className={styles.statusNote}>Completed room deadlines appear here. University work follows your university’s pending-work list.</p>}


        {editor && !readOnly && (editor.id || data?.canCreate) && <Modal id={`deadline-dialog-${roomId}`} title={editor.id ? 'Edit deadline' : 'New deadline'}
            busy={busy} onClose={() => { setEditor(null); setError(''); }}>
            <div className={`${styles.panel} ${styles.popupPanel}`}>
                <form className={`${styles.editor} ${styles.popupForm}`} onSubmit={submit}>
                    {global && !editor.id && <label>Room<select name="roomId" value={values.roomId} onChange={change} required disabled={busy}><option value="">Choose a room</option>{data?.rooms?.filter(r => r.canCreate).map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>}
                    <label>Deadline title<input name="title" value={values.title} onChange={change}
                        maxLength={150} required disabled={busy} placeholder="e.g. Submit project report" /></label>
                    <label>Details<textarea name="description" rows={3} value={values.description}
                        onChange={change} maxLength={3000} disabled={busy} placeholder="Optional instructions" /></label>
                    <label>Due date and time<input name="dueAt" type="datetime-local" value={values.dueAt}
                        onChange={change} required disabled={busy} />
                        <small>Entered in {timeZone()}. Automatically added to the room calendar.</small>
                    </label>
                    {error && <p role="alert" className={styles.error}>{error}</p>}
                    <div className={styles.formActions}>
                        <button type="button" className={styles.cancelButton} disabled={busy}
                            onClick={() => { setEditor(null); setError(''); }}>Cancel</button>
                        <button type="submit" className={styles.saveButton} disabled={busy}>
                            {busy ? 'Saving…' : editor.id ? 'Save deadline' : 'Create deadline'}
                        </button>
                    </div>
                </form>
            </div>
        </Modal>}

        {error && !editor && <p role="alert" className={styles.error}>{error} <button
            type="button" className={styles.textButton} disabled={busy} onClick={() => load()}>Retry</button></p>}
        {!data && !error && <Skeleton kind="deadline-rows" count={compact ? 2 : 3} />}
        {data && data.deadlines.length === 0 && <div className={styles.empty}><strong>{completed ? 'No completed deadlines yet' : source !== 'all' || selectedRoom ? 'No deadlines in this view' : 'Nothing due right now'}</strong><p>{completed ? 'Room deadlines you finish will be listed here.' : global ? 'Try another source or check your latest university sync.' : 'Room deadlines will appear here.'}</p>{global && <Link to="/dashboard/university">Open University</Link>}</div>}

        <div className={styles.list}>
            {displayed.map((row, index) => {
                const timing = deadlineTime(row.dueAt, zone, state.receivedAt ?? Date.parse(row.dueAt));
                const previous = displayed[index - 1];
                const group = completed ? 'Completed' : timing.group;
                const showGroup = global && !compact && (!previous || (completed ? 'Completed' : deadlineTime(previous.dueAt, zone, state.receivedAt ?? Date.parse(previous.dueAt)).group) !== group);
                const moellim = row.source === 'moellim';
                return <Fragment key={row.id}>
                    {showGroup && <h2 className={styles.groupHeading} data-overdue={timing.overdue && !completed}>{group}</h2>}
                    <details className={styles.card} data-overdue={timing.overdue && !row.completed} open={String(row.id) === focusedId || undefined}>
                    <summary>
                        <span className={styles.dateTile} aria-hidden="true"><small>{timing.month}</small><b>{timing.day}</b></span>
                        <span className={styles.itemContent}>
                            {global && <span className={styles.origin}><span className={styles.sourceBadge} data-source={moellim ? 'moellim' : 'room'}>
                                <svg viewBox="0 0 24 24" aria-hidden="true">{moellim ? <path d="m2 9 10-5 10 5-10 5L2 9Zm4 2v6c4 3 8 3 12 0v-6m4-2v8" /> : <path d="M3 7h7l2 2h9v11H3Zm0 0V4h7l2 3" />}</svg>
                                {moellim ? row.roomName?.split(' · ')[0] || 'University' : 'Room'}</span><span className={styles.roomName}>{row.roomName?.replace(/^Moellim · /, '')}</span></span>}
                            <strong>{row.title}</strong>
                            <span className={styles.itemStatus} data-overdue={timing.overdue && !row.completed}>{row.completed ? 'Completed' : timing.status}</span>
                        </span>
                        <time className={styles.when} dateTime={row.dueAt}><b>{timing.time}</b><span>{timing.date}</span></time>
                        <svg className={styles.chevron} viewBox="0 0 20 20" aria-hidden="true"><path d="m6 8 4 4 4-4" /></svg>
                    </summary>
                    <div className={styles.details}>
                        {row.description && <p>{row.description}</p>}
                        {row.source === 'moellim' && <a className={styles.calendarLink} href={row.url} target="_blank" rel="noreferrer">Open on university platform</a>}
                        {global && data?.rooms?.find(r => r.id === row.roomId) && <Link className={styles.calendarLink} to={`/dashboard/rooms/${data.rooms.find(r => r.id === row.roomId).token}?view=calendar`}>Open room calendar</Link>}
                        {!readOnly && row.canEdit && <div className={styles.cardActions}>
                            <button type="button" disabled={busy} onClick={() => openEditor(row)}>Edit deadline</button>
                            <button type="button" disabled={busy} onClick={() => mutate(`/rooms/${row.roomId || roomId}/deadlines/${row.id}`, 'PATCH', { completed: !row.completed })}>
                                {row.completed ? 'Reopen deadline' : 'Mark complete'}
                            </button>
                            <button type="button" className={styles.deleteButton} disabled={busy} onClick={() => remove(row)}>Delete deadline</button>
                        </div>}
                    </div>
                </details></Fragment>;
            })}
        </div>
        {!compact && data?.nextOffset != null && <button type="button" className={styles.textButton}
            disabled={loadingMore || busy} onClick={more}>{loadingMore ? 'Loading…' : 'Load more deadlines'}</button>}
    </section>;
}
