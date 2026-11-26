import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { api } from '../../api';
import { useAccount } from '../account/AccountContext';
import { formatEventTime, localDateTime, timeZone } from '../events/eventTime';
import styles from './Deadlines.module.css';
import Modal from '../../components/Modal';
import Skeleton from '../../components/Skeleton';

export default function DeadlinesPanel({ roomId, compact = false, onViewAll, readOnly = false, startCreating = false, embedded = false }) {
    const [params] = useSearchParams();
    const focusedId = params.get('deadline');
    const [focused, setFocused] = useState(null);
    const [selectedRoom, setSelectedRoom] = useState('');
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
    const filter = global && selectedRoom ? `&roomId=${encodeURIComponent(selectedRoom)}` : '';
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

    const rows = data?.deadlines || [];
    const linked = !compact && String(focused?.id) === focusedId ? focused : null;
    const displayed = linked ? [rows.find(row => row.id === linked.id) || linked, ...rows.filter(row => row.id !== linked.id)] : rows;
    return <section className={`${styles.panel} ${compact ? styles.compact : ''}`} aria-label="Deadlines">
        <div className={styles.heading}>
            <div>
                {compact || embedded ? <h2>Deadlines</h2> : <h1>Deadlines</h1>}
                {!compact && <p>{global ? 'Room deadlines and your synchronized Moellim work, together.' : 'All deadlines automatically appear in their room calendar.'}</p>}
            </div>
            <div className={styles.headingActions}>
                <button type="button" className={styles.addButton} disabled={readOnly || !data?.canCreate || busy}
                    aria-haspopup="dialog" aria-expanded={Boolean(editor)} aria-controls={`deadline-dialog-${roomId}`}
                    onClick={() => openEditor()}>{compact ? '+ Deadline' : '+ New deadline'}</button>
                {compact && onViewAll && <button type="button" className={styles.textButton}
                    onClick={onViewAll}>View all <span aria-hidden="true">→</span></button>}
            </div>
        </div>

        {!compact && <div className={styles.tabs} aria-label="Deadline status">
            {global && <label className={styles.roomFilter}>Room <select value={selectedRoom} onChange={e => {setSelectedRoom(e.target.value); setEditor(null); setError('');}}><option value="">All rooms</option>{roomChoices.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>}
            {!global && <Link className={styles.calendarLink} to="?view=calendar">Calendar</Link>}
            <button type="button" aria-pressed={!completed} disabled={busy || loadingMore}
                onClick={() => { setEditor(null); setError(''); setCompleted(false); }}>Active</button>
            <button type="button" aria-pressed={completed} disabled={busy || loadingMore}
                onClick={() => { setEditor(null); setError(''); setCompleted(true); }}>Completed</button>
        </div>}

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
        {data && data.deadlines.length === 0 && <p className={styles.empty}>
            {completed ? 'No completed deadlines yet.' : 'No active deadlines. Add a room deadline or synchronize Moellim.'}
        </p>}

        <div className={styles.list}>
            {displayed.map(row => {
                const overdue = !row.completed && Date.parse(row.dueAt) < state.receivedAt;
                return <details key={row.id} className={styles.card} open={String(row.id) === focusedId || undefined}>
                    <summary>
                        <span className={styles.marker} aria-hidden="true">{row.completed ? '✓' : ''}</span>
                        <strong>{row.title}{global && <small className={styles.roomName}>{row.roomName}</small>}</strong>
                        <span className={`${styles.when} ${overdue ? styles.overdue : ''}`}>
                            {overdue && <span>Overdue · </span>}
                            <time dateTime={row.dueAt}>{formatEventTime(row.dueAt, settings?.timezone)}</time>
                        </span>
                    </summary>
                    <div className={styles.details}>
                        {row.description && <p>{row.description}</p>}
                        {row.source === 'moellim' && <a className={styles.calendarLink} href={row.url} target="_blank" rel="noreferrer">Open in Moellim</a>}
                        {global && data?.rooms?.find(r => r.id === row.roomId) && <Link className={styles.calendarLink} to={`/dashboard/rooms/${data.rooms.find(r => r.id === row.roomId).token}?view=calendar`}>Open room calendar</Link>}
                        {!readOnly && row.canEdit && <div className={styles.cardActions}>
                            <button type="button" disabled={busy} onClick={() => openEditor(row)}>Edit deadline</button>
                            <button type="button" disabled={busy} onClick={() => mutate(`/rooms/${row.roomId || roomId}/deadlines/${row.id}`, 'PATCH', { completed: !row.completed })}>
                                {row.completed ? 'Reopen deadline' : 'Mark complete'}
                            </button>
                            <button type="button" className={styles.deleteButton} disabled={busy} onClick={() => remove(row)}>Delete deadline</button>
                        </div>}
                    </div>
                </details>;
            })}
        </div>
        {!compact && data?.nextOffset != null && <button type="button" className={styles.textButton}
            disabled={loadingMore || busy} onClick={more}>{loadingMore ? 'Loading…' : 'Load more deadlines'}</button>}
    </section>;
}
