import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { api } from '../../api';
import { useAccount } from '../account/AccountContext';
import EventListLoading from './EventListLoading';
import AddIcon from '../../components/icons/AddIcon';
import EventForm from './EventForm';
import { useEvents } from './useEvents';
import { REMINDERS, formatEventTime } from './eventTime';
import styles from './Events.module.css';

export default function EventsPanel({ roomToken = '', startCreating = false, embedded = false }) {
    const { user, settings } = useAccount();
    const [past, setPast] = useState(false);
    const [search] = useSearchParams();
    const focus = search.get('event') || '';
    const { data, error, update, retry, path, beginMutation } = useEvents(roomToken, past, 50, focus);
    const [editor, setEditor] = useState(() => startCreating ? {} : null);
    const [actionError, setActionError] = useState('');
    const [loadingMore, setLoadingMore] = useState(false);
    const canCreate = data?.rooms.some(room => room.canCreate && (!roomToken || room.token === roomToken));
    function replaceEvent(id, change) {
        update(current => ({ ...current,
            events: current.events.map(row => row.id === id ? change(row) : row).filter(Boolean),
            focusedEvent: current.focusedEvent?.id === id ? change(current.focusedEvent) : current.focusedEvent,
        }));
    }
    async function save(values) {
        const done = beginMutation();
        const existing = editor?.event?.id ? editor.event : null;
        const id = existing?.id || 'pending-' + crypto.randomUUID();
        const optimistic = { ...existing, ...values, id, roomName: data.rooms.find(room => room.token === values.roomToken)?.name,
            creatorName: user.name, canEdit: false, pending: true };
        setEditor(null); setActionError('');
        update(current => ({ ...current, events: [optimistic, ...current.events.filter(row => row.id !== id)].sort((a,b) => Date.parse(a.startsAt) - Date.parse(b.startsAt)), focusedEvent: current.focusedEvent?.id === id ? optimistic : current.focusedEvent }));
        try {
            const result = await api('/events' + (existing ? '/' + existing.id : ''), { method: existing ? 'PATCH' : 'POST', body: values });
            replaceEvent(id, () => result);
        } catch (err) {
            update(current => ({ ...current, events: current.events.filter(row => row.id !== id).concat(existing ? [existing] : []), focusedEvent: current.focusedEvent?.id === id ? existing : current.focusedEvent }));
            setActionError(err.message);
            setEditor(existing ? {event:{...existing,...values}} : {draft:values});
        } finally { done(); }
    }
    async function cancel(event) {
        const done = beginMutation();
        setActionError('');
        replaceEvent(event.id, () => null);
        try {
            await api('/events/' + event.id, { method: 'DELETE' });
        } catch (err) {
            update(current => ({ ...current, events: [...current.events, event].sort((a,b) => Date.parse(a.startsAt) - Date.parse(b.startsAt)), focusedEvent: String(event.id) === focus ? event : current.focusedEvent }));
            setActionError(err.message);
        } finally { done(); }
    }
    async function reminder(event, value) {
        const done = beginMutation();
        const minutes = value === '' ? null : Number(value);
        replaceEvent(event.id, row => ({ ...row, reminderMinutes: minutes, reminderPending: true }));
        try {
            await api(`/events/${event.id}/reminder`, { method: 'PUT', body: { minutes } });
            replaceEvent(event.id, row => ({ ...row, reminderPending: false }));
        }
        catch (err) {
            replaceEvent(event.id, () => event);
            setActionError(err.message);
        } finally { done(); }
    }
    async function more() {
        setLoadingMore(true);
        try {
            const result = await api(path + '&offset=' + data.nextOffset);
            update(current => ({ ...result, events: [...new Map([...current.events, ...result.events].map(row => [row.id,row])).values()] }));
        } catch (err) { setActionError(err.message); }
        finally { setLoadingMore(false); }
    }
    return <section className={styles.page}>
        <header className={styles.heading}><div><p className={styles.eyebrow}>Make time for your team</p>{embedded ? <h2>Events</h2> : <h1>Events</h1>}<p>Meetings, milestones, and everything coming up.</p></div>
            <button type="button" className={styles.primary} disabled={!canCreate} onClick={() => { setPast(false); setEditor({}); }}><AddIcon /> New event</button></header>
        <div className={styles.tabs}><button type="button" aria-pressed={!past} onClick={() => setPast(false)}>Upcoming</button><button type="button" aria-pressed={past} onClick={() => setPast(true)}>Past events</button><Link to="/dashboard/settings">Reminder settings</Link></div>
        {actionError && <p role="alert" className={styles.error}>{actionError} Please try again.</p>}
        {error && <p role="alert" className={styles.error}>{error} <button type="button" onClick={retry}>Retry</button></p>}
        {editor && data && (editor.event?.id || canCreate) && <EventForm key={editor.event?.id || 'new'} event={editor.event?.id ? editor.event : undefined} draft={editor.draft} rooms={data.rooms} roomToken={roomToken} defaultReminder={settings?.reminderMinutes || 30} onCancel={() => setEditor(null)} onSubmit={save} />}
        {focus && data && !data.focusedEvent && <p className={styles.muted}>This event was cancelled or is no longer available to you.</p>}
        {data?.focusedEvent && !data.events.some(event => event.id === data.focusedEvent.id) && <div className={styles.selected}><p className={styles.muted}>Selected event</p><EventCard event={data.focusedEvent} zone={settings?.timezone} past={data.focusedEvent.isPast} highlighted onEdit={() => setEditor({ event: data.focusedEvent })} onCancel={() => cancel(data.focusedEvent)} onReminder={value => reminder(data.focusedEvent,value)} /></div>}
        {!data ? !error && <EventListLoading past={past} /> : !data.events.length ? <div className={styles.empty}><span aria-hidden="true">◷</span><h2>{past ? 'No past events' : 'A little time, well spent.'}</h2><p>{data.rooms.length ? past ? 'Finished events will appear here.' : 'Plan a meeting or a milestone for your room.' : 'Create or join a room to start adding events.'}</p>{!data.rooms.length && <Link to="/dashboard/rooms">Go to rooms →</Link>}</div>
            : <div className={styles.list} aria-live="polite">{data.events.map(event => <EventCard key={event.id} event={event} zone={settings?.timezone} past={past} highlighted={String(event.id) === search.get('event')} onEdit={() => setEditor({ event })} onCancel={() => cancel(event)} onReminder={value => reminder(event,value)} />)}</div>}
        {data?.nextOffset != null && <button type="button" className={styles.quiet} disabled={loadingMore} onClick={more}>{loadingMore ? 'Loading…' : 'Load more events'}</button>}
    </section>;
}

function EventCard({ event, zone, past, highlighted, onEdit, onCancel, onReminder }) {
    const [confirm, setConfirm] = useState(false);
    const start = new Date(event.startsAt);
    const link = /^https?:\/\//i.test(event.location || '') ? event.location : null;
    return <article className={`${styles.card} ${highlighted ? styles.highlight : ''}`} aria-busy={event.pending || undefined}>
        <div className={styles.date}><strong>{new Intl.DateTimeFormat(undefined, {day:'numeric',timeZone:zone || undefined}).format(start)}</strong><span>{new Intl.DateTimeFormat(undefined, {month:'short',timeZone:zone || undefined}).format(start)}</span></div>
        <div className={styles.eventBody}><div className={styles.tags}><span>{event.roomName}</span>{event.pending && <span role="status">Saving…</span>}</div><h2>{event.title}</h2>
            <p className={styles.when}>{formatEventTime(event.startsAt, zone)} · {event.durationMinutes} min</p>
            {event.description && <p className={styles.description}>{event.description}</p>}
            {event.location && <p className={styles.location}>{link ? <a href={link} target="_blank" rel="noreferrer">{event.location} ↗</a> : event.location}</p>}
            {!past && !event.pending && <label className={styles.reminder}>Your extra reminder<select disabled={event.reminderPending} aria-label={`Reminder for ${event.title}`} value={event.reminderMinutes ?? ''} onChange={e => onReminder(e.target.value)}><option value="">Use my settings</option><option value="0">No extra reminder</option>{REMINDERS.map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select>{event.reminderPending && <span role="status">Saving…</span>}</label>}
            {event.canEdit && !past && !event.pending && !event.reminderPending && <div className={styles.cardActions}><button type="button" onClick={onEdit}>Edit</button><button type="button" onClick={() => setConfirm(value => !value)}>Cancel event</button>{confirm && <span>Cancel for everyone? <button type="button" onClick={onCancel}>Yes, cancel</button><button type="button" onClick={() => setConfirm(false)}>Keep event</button></span>}</div>}
        </div>
    </article>;
}
