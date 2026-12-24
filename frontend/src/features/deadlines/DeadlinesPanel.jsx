import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { api } from '../../api';
import { useAccount } from '../account/AccountContext';
import { localDateTime, timeZone } from '../events/eventTime';
import styles from './Deadlines.module.css';
import Modal from '../../components/Modal';
import { DeadlineRowsLoading } from './DeadlineLoading';
import AddIcon from '../../components/icons/AddIcon';
import floating from '../rooms/MobileRoomActions.module.css';
import DeadlineIllustration from './DeadlineIllustration';
import { deadlineDate, deadlineDay, deadlineDaysRemaining, deadlineLabels, deadlineState, useDeadlineClock } from './deadlinePresentation';
import DeadlineCard from './DeadlineCard';
import DeadlineOptions from './DeadlineOptions';
import countdownStyles from './DeadlineCountdown.module.css';

function RoomCalendarLink() {
    return <Link className={styles.calendarIcon} to="/dashboard/calendar" aria-label="Open calendar" title="Open calendar">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
            <rect x="3" y="4.5" width="18" height="17" rx="4" />
            <path d="M7.5 2.5v4m9-4v4M3 9.5h18" />
            <path d="M7.5 13.5h.01M12 13.5h.01M16.5 13.5h.01M7.5 17.5h.01M12 17.5h.01" strokeWidth="2.1" />
            <circle cx="16.5" cy="17.5" r="1.75" fill="currentColor" stroke="none" />
        </svg>
    </Link>;
}

export default function DeadlinesPanel({ roomId, mobileRoom = false, compact = false, onViewAll, readOnly = false, startCreating = false, embedded = false, university = false }) {
    const [params] = useSearchParams();
    const focusedId = university && params.get('activity') ? `moodle-${params.get('activity')}` : params.get('deadline');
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
    const [values, setValues] = useState({ title: '', description: '', dueAt: '', dueDate: '', dateOnly: false, isEvent: false, roomId: '' });
    const [busy, setBusy] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const revision = useRef(0);
    const pending = useRef(false);
    const limit = compact ? 3 : 50;
    const root = global ? '/dashboard/deadlines' : `/rooms/${roomId}/deadlines`;
    const filter = global ? `&source=${university ? 'moellim' : source}${!university && selectedRoom ? `&roomId=${encodeURIComponent(selectedRoom)}` : ''}` : '';
    const key = `${root}:${completed}:${limit}:${filter}`;
    const data = state.key === key ? state.data : null;

    const load = useCallback(async (offset = 0, append = false) => {
        const version = ++revision.current;
        try {
            const result = await api(`${root}?completed=${completed}&limit=${limit}&offset=${offset}${filter}`);
            if (version !== revision.current) return;
            if (global && result.rooms) setRoomChoices(result.rooms);
            setState(previous => ({ key, data: append && previous.key === key && previous.data ? {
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
        window.addEventListener('compose:deadlines-changed', refresh);
        return () => {
            cancelAnimationFrame(frame);
            revision.current += 1;
            clearInterval(timer);
            document.removeEventListener('visibilitychange', refresh);
            window.removeEventListener('compose:deadlines-changed', refresh);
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
        setValues({ title: row.title || '', description: row.description || '', isEvent: Boolean(row.isEvent),
            dueDate: row.dueDate || '', dateOnly: Boolean(row.dueDate), dueAt: row.dueAt ? localDateTime(row.dueAt) : '', roomId: String(row.roomId || selectedRoom || data?.rooms?.find(r => r.canCreate)?.id || roomId || '') });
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
            if (focused && (path.endsWith(`/${focused.id}`) || result?.id === focused.id)) setFocused(method === 'DELETE' ? null : result);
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
        const body = { title, description: values.description.trim(), isEvent: values.isEvent };
        if (values.dateOnly) {
            if (!values.dueDate) { setError('Choose a date.'); return; }
            if (!editor.id || values.dueDate !== editor.dueDate) {
                body.dueDate = values.dueDate;
                body.dueTimezone = timeZone();
            }
        } else if (!editor.id || editor.dueDate || values.dueAt !== localDateTime(editor.dueAt)) {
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
    const rows = data?.deadlines;
    const linked = !compact && String(focused?.id) === focusedId ? focused : null;
    const entries = useMemo(() => {
        const list = rows || [];
        const displayed = linked ? [list.find(row => row.id === linked.id) || linked, ...list.filter(row => row.id !== linked.id)] : list;
        return displayed.map(row => ({ row, timing: deadlineDate(row.dueAt, zone, row.dueDate) }));
    }, [rows, linked, zone]);
    const now = useDeadlineClock(entries.some(({ row }) => !row.completed));
    const today = deadlineDay(now, zone);
    const visibleEntries = entries.map(({ row, timing }) => {
        return {
            row,
            timing,
            state: deadlineState(timing, today, now, row.completed, row.isEvent),
            daysRemaining: row.dueDate ? deadlineDaysRemaining(timing, today) : undefined,
        };
    }).filter(({ state, row }) => completed || state !== 'past' || row.id === linked?.id);
    if (completed) visibleEntries.sort((a, b) => Number(a.state === 'past') - Number(b.state === 'past'));
    const createButton = <button type="button" className={mobileRoom ? floating.toggle : styles.addButton}
        disabled={readOnly || !data?.canCreate || busy} aria-haspopup="dialog" aria-expanded={Boolean(editor)}
        aria-controls={`deadline-dialog-${roomId}`} aria-label={mobileRoom ? 'New deadline' : undefined} onClick={() => openEditor()}>
        {mobileRoom ? <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M12 4v16M4 12h16" /></svg>
            : <><AddIcon />{compact ? 'Deadline' : 'New deadline'}</>}
    </button>;
    return <section className={`${styles.panel} ${compact ? styles.compact : ''} ${global && !compact ? styles.globalPanel : ''} ${university ? styles.universityPanel : ''} ${mobileRoom ? styles.mobileRoom : ''}`} aria-label={university ? 'Course activity deadlines' : 'Deadlines'}>
        <div className={`${styles.heading} ${global && !compact && !university ? styles.pageHeading : ''}`}>
            <div>
                {university ? <h2>Course activity</h2> : compact || embedded ? <h2>Deadlines</h2> : <h1>Deadlines</h1>}
                {!mobileRoom && !compact && <p>{university ? 'Assignments, quizzes and what’s due next.' : global ? 'Due dates from your rooms and university.' : 'These deadlines appear in each member’s personal calendar.'}</p>}
            </div>
            {global && !compact && !university && <DeadlineIllustration />}
            {!university && <div className={styles.headingActions}>
                {!global && !compact && <RoomCalendarLink />}
                {!mobileRoom && createButton}
                {compact && onViewAll && <button type="button" className={styles.textButton}
                    onClick={onViewAll}>View all <span aria-hidden="true">→</span></button>}
            </div>}
        </div>

        {!compact && <div className={styles.toolbar}>
            <div className={styles.tabs} aria-label="Deadline status">
                <button type="button" aria-pressed={!completed} disabled={busy || loadingMore}
                    onClick={() => { setEditor(null); setError(''); setCompleted(false); }}>Active</button>
                <button type="button" aria-pressed={completed} disabled={busy || loadingMore}
                    onClick={() => { setEditor(null); setError(''); setCompleted(true); }}>Completed</button>
            </div>
            {global && !university && <label className={styles.roomFilter}>Source<select aria-label="Deadline source" value={source} disabled={busy || loadingMore} onChange={event => { setSource(event.target.value); setSelectedRoom(''); }}>
                <option value="all">All sources</option><option value="moellim">University</option><option value="room">Rooms</option>
            </select></label>}
            {global && !university && source !== 'moellim' && <label className={styles.roomFilter}>Room<select value={selectedRoom} disabled={busy || loadingMore} onChange={e => {setSelectedRoom(e.target.value); setEditor(null); setError('');}}><option value="">All rooms</option>{roomChoices.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>}
            {global && <>
                <Link className={styles.calendarLink} to="/dashboard/calendar">Calendar</Link>
                <Link className={styles.zone} to="/dashboard/settings" title="Change your display time zone">Times in {zone.replaceAll('_', ' ')}</Link>
            </>}
        </div>}
        {global && completed && <p className={styles.statusNote}>{!university && 'Completed deadlines and past events appear here. '}Marking university work done in Compose does not submit it to your university.</p>}


        {editor && !readOnly && (editor.id || data?.canCreate) && <Modal id={`deadline-dialog-${roomId}`} title={editor.id ? 'Edit deadline' : 'New deadline'}
            busy={busy} onClose={() => { setEditor(null); setError(''); }}>
            <div className={`${styles.panel} ${styles.popupPanel}`}>
                <form className={`${styles.editor} ${styles.popupForm}`} onSubmit={submit}>
                    {global && !editor.id && <label>Room<select name="roomId" value={values.roomId} onChange={change} required disabled={busy}><option value="">Choose a room</option>{data?.rooms?.filter(r => r.canCreate).map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>}
                    <label>Deadline title<input name="title" value={values.title} onChange={change}
                        maxLength={150} required disabled={busy} placeholder="e.g. Submit project report" /></label>
                    <label>Details<textarea name="description" rows={3} value={values.description}
                        onChange={change} maxLength={3000} disabled={busy} placeholder="Optional instructions" /></label>
                    <DeadlineOptions values={values} disabled={busy}
                        onChange={(name, value) => setValues(current => ({ ...current, [name]: value }))} />
                    {values.dateOnly ? <label>Date<input name="dueDate" type="date" value={values.dueDate}
                        onChange={change} required disabled={busy} /><small>Reminder at 9 AM in {timeZone()}. No specific due time.</small></label>
                        : <label>{values.isEvent ? 'Event date and time' : 'Due date and time'}<input name="dueAt" type="datetime-local" value={values.dueAt}
                        onChange={change} required disabled={busy} /><small>Entered in {timeZone()}. Added to your personal calendar.</small></label>}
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
        {!data && !error && <DeadlineRowsLoading count={compact ? 2 : 3} grouped={global && !compact} showSource={global} />}
        {data && visibleEntries.length === 0 && <div className={styles.empty}><strong>{completed ? 'No completed deadlines yet' : university ? 'You’re all caught up' : source !== 'all' || selectedRoom ? 'No deadlines in this view' : 'Nothing due right now'}</strong><p>{university ? completed ? 'Finished course work will appear here.' : 'New course deadlines will appear after your next sync.' : completed ? 'Room deadlines you finish will be listed here.' : global ? 'Try another source or check your latest university sync.' : 'Room deadlines will appear here.'}</p>{global && !university && <Link to="/dashboard/university">Open University</Link>}</div>}

        <div className={styles.list}>
            {visibleEntries.map(({ row, timing, state, daysRemaining }, index) => {
                const grouped = global && !compact;
                const showGroup = grouped && visibleEntries[index - 1]?.state !== state;
                return <Fragment key={row.id}>
                    {showGroup && <h2 className={`${styles.groupHeading} ${countdownStyles.tone}`} data-state={state}>{state === 'past' ? 'Past events' : deadlineLabels[state]}</h2>}
                    <DeadlineCard row={row} timing={timing} state={state} daysRemaining={daysRemaining} grouped={grouped} global={global}
                        readOnly={readOnly} busy={busy} now={now} focused={String(row.id) === focusedId}
                        onEdit={openEditor} onRemove={remove}
                        onComplete={item => mutate(
                            item.source === 'moellim' ? `/moellim/activities/${String(item.id).replace('moodle-', '')}/completion` : `/rooms/${item.roomId || roomId}/deadlines/${item.id}/completion`,
                            'PUT', { completed: !item.completed })}
                        onCompleteRoom={item => mutate(`/rooms/${item.roomId || roomId}/deadlines/${item.id}`,
                            'PATCH', { completed: !item.roomCompleted })} />
                </Fragment>;
            })}
        </div>
        {!compact && data?.nextOffset != null && <button type="button" className={styles.textButton}
            disabled={loadingMore || busy} onClick={more}>{loadingMore ? 'Loading…' : 'Load more deadlines'}</button>}
        {mobileRoom && !readOnly && data?.canCreate && <div className={floating.floating} data-tab-swipe-ignore>
            {createButton}
        </div>}
    </section>;
}

