import Skeleton, { SkeletonBar } from '../../components/Skeleton';
import { useEffect, useId, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../../api';
import CalendarSubscription from './CalendarSubscription';
import styles from './PersonalCalendar.module.css';
import { useAccount } from '../account/AccountContext';

const key = date => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');


const kinds = [['deadline', 'Room deadlines'], ['university', 'University'], ['task', 'Tasks'], ['event', 'Events']];
const calendarKind = item => item.isEvent ? 'event' : item.kind;

function CalendarEntriesLoading({ agenda = false }) {
    const entries = <ul className={styles.entries}>{[73, 61].map(width => <li key={width} className={styles.entryLoading}>
        <SkeletonBar width={58} height={13} />
        <div className="compose-skeleton-lines"><SkeletonBar width={width + '%'} height={16} /><SkeletonBar width={94} height={12} /></div>
    </li>)}</ul>;
    return <Skeleton label="Loading calendar items" className={agenda ? styles.agenda : undefined}>
        {agenda ? <section><h3><SkeletonBar width={94} height={14} /></h3>{entries}</section> : entries}
    </Skeleton>;
}

export default function PersonalCalendar() {
    const account = useAccount();
    const zone = account?.settings?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    const storageKey = 'compose-calendar-filters:' + account?.user?.id;
    const [hidden, setHidden] = useState(() => {
        try {
            const stored = JSON.parse(localStorage.getItem(storageKey));
            return Array.isArray(stored) ? stored.filter(value => kinds.some(([kind]) => value === kind)) : [];
        } catch { return []; }
    });
    function toggleKind(kind) {
        const next = hidden.includes(kind) ? hidden.filter(value => value !== kind) : [...hidden, kind];
        setHidden(next);
        try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* Storage is optional. */ }
    }
    const dayKey = value => {
        const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(value)).map(part => [part.type, part.value]));
        return parts.year + '-' + parts.month + '-' + parts.day;
    };
    const [month, setMonth] = useState(() => key(new Date()).slice(0, 7));
    const [state, setState] = useState(null);
    const [selection, setSelection] = useState(() => key(new Date()));
    const detailsId = useId();
    const [syncOpen, setSyncOpen] = useState(false);
    const [view, setView] = useState('month');
    const [roomFilter, setRoomFilter] = useState('all');
    const [completed, setCompleted] = useState(true);
    const [retry, setRetry] = useState(0);
    const [year, number] = month.split('-').map(Number);
    const first = new Date(year, number - 1, 1);
    const days = new Date(year, number, 0).getDate();
    const offset = (first.getDay() + 6) % 7;
    const today = dayKey(new Date());
    const clock = new Intl.DateTimeFormat(undefined, { timeZone: zone, hour: 'numeric', minute: '2-digit' });
    useEffect(() => {
        const controller = new AbortController();
        let running = false;
        async function refresh() {
            if (running || controller.signal.aborted) return;
            running = true;
            try {
                const data = await api(`/calendar/personal?${new URLSearchParams({ month, zone })}`, { signal: controller.signal });
                if (!controller.signal.aborted) setState({ month, zone, items: data.items });
            } catch (error) {
                if (!controller.signal.aborted) setState(current => ({ month, zone, items: current?.month === month && current?.zone === zone ? current.items : [], error: error.message }));
            } finally { running = false; }
        }
        refresh();
        const timer = setInterval(() => { if (!document.hidden) refresh(); }, 30000);
        const visible = () => { if (!document.hidden) refresh(); };
        window.addEventListener('compose:deadlines-changed', refresh);
        document.addEventListener('visibilitychange', visible);
        return () => {
            controller.abort(); clearInterval(timer);
            window.removeEventListener('compose:deadlines-changed', refresh);
            document.removeEventListener('visibilitychange', visible);
        };
    }, [month, zone, retry]);
    const loaded = state?.month === month && state?.zone === zone ? state : null;
    const items = (loaded?.items || []).filter(item => !hidden.includes(calendarKind(item)) && (roomFilter === 'all' || String(item.roomId) === roomFilter) && (completed || !item.completed));
    const byDay = new Map();
    for (const item of items) {
        const date = item.dueDate || dayKey(item.at);
        if (!date.startsWith(month)) continue;
        if (!byDay.has(date)) byDay.set(date, []);
        byDay.get(date).push(item);
    }
    const selectedDate = selection?.startsWith(month + '-') ? selection : month === today.slice(0, 7) ? today : month + '-01';
    const selectedTitle = new Date(selectedDate + 'T12:00:00').toLocaleDateString(undefined, { dateStyle: 'full' });
    function move(by) { setMonth(key(new Date(year, number - 1 + by, 1)).slice(0, 7)); }
    const renderItems = rows => <ul className={styles.entries}>{rows.map(item => <li key={item.kind + item.id} data-completed={item.completed} data-kind={calendarKind(item)}>
        <Link to={item.url}><time dateTime={item.dueDate || item.at}>{item.dueDate ? 'All day' : clock.format(new Date(item.at))}</time><span><strong>{item.title}</strong>{item.kind === 'event' && item.description && <small>{item.description}</small>}<small>{item.sourceName || item.category}{item.completed ? ' · Completed' : ''}</small></span></Link>
    </li>)}</ul>;
    return <section className={styles.page} aria-label="Personal calendar">
        <header className={styles.header}>
            <h2>Calendar</h2>
            <details className={styles.options} onKeyDown={event => {
                if (event.key === 'Escape') {
                    event.currentTarget.open = false;
                    event.currentTarget.querySelector('summary').focus();
                }
            }}>
                <summary aria-label="Calendar options" title="Calendar options">
                    <svg className={styles.optionsIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                        <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
                        <circle cx="15" cy="7" r="2" />
                        <circle cx="9" cy="17" r="2" />
                    </svg>
                    {(hidden.length > 0 || roomFilter !== 'all' || !completed) && <span className={styles.filterDot} aria-label="Filters active" />}
                </summary>
                <div className={styles.optionsBody}>
                    <p className={styles.zone}>Times in {zone.replaceAll('_', ' ')}. Date-only reminders at 9 AM in the item’s time zone.</p>
            <div className={styles.views} aria-label="Calendar view">{['month', 'agenda'].map(mode => <button key={mode} type="button" aria-pressed={view === mode} onClick={() => setView(mode)}>{mode === 'month' ? 'Month' : 'Agenda'}</button>)}</div>
        <fieldset className={styles.filters}><legend>Show in calendar</legend>
            {kinds.map(([kind, label]) => <label key={kind}><input type="checkbox" checked={!hidden.includes(kind)} onChange={() => toggleKind(kind)} />{label}</label>)}
            <label><input type="checkbox" checked={completed} onChange={e => setCompleted(e.target.checked)} /> Completed</label>
            <label>Room<select aria-label="Calendar room" value={roomFilter} onChange={e => setRoomFilter(e.target.value)}><option value="all">All rooms</option>{[...new Map((loaded?.items || []).filter(item => item.roomId).map(item => [item.roomId, item.sourceName])).entries()].map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
            <span>{items.length} items</span>
        </fieldset>
                    <div className={styles.headerActions}>
                        <Link to="/dashboard/deadlines">View all deadlines</Link>
                        <button type="button" onClick={event => {
                            const details = event.currentTarget.closest('details');
                            details.open = false;
                            details.querySelector('summary').focus();
                            setSyncOpen(true);
                        }}>Google Calendar ↗</button>
                    </div>
                    <button className={styles.closeOptions} type="button" onClick={event => {
                        const details = event.currentTarget.closest('details');
                        details.open = false;
                        details.querySelector('summary').focus();
                    }}>Done</button>
                </div>
            </details>
        </header>
        <div className={styles.toolbar}>
            <label className={styles.month}><span>{first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</span><input type="month" aria-label="Choose month" value={month} min="2000-01" max="2200-12" onChange={e => { if (/^(20\d{2}|21\d{2}|2200)-(0[1-9]|1[0-2])$/.test(e.target.value)) setMonth(e.target.value); }} /></label>
            <div className={styles.navigation}><button type="button" aria-label="Previous month" onClick={() => move(-1)}>‹</button>
                <button type="button" onClick={() => { setMonth(today.slice(0, 7)); setSelection(today); }}>Today</button>
                <button type="button" aria-label="Next month" onClick={() => move(1)}>›</button></div>
        </div>
        {loaded?.error && <p role="alert">{loaded.error} <button type="button" onClick={() => setRetry(n => n + 1)}>Retry</button></p>}
        {view === 'month' ? <div className={styles.grid} role="group" aria-label={first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}>
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(day => <div className={styles.weekday} key={day}>{day}</div>)}
            {Array.from({ length: Math.ceil((offset + days) / 7) * 7 }, (_, index) => {
                const day = index - offset + 1;
                if (day < 1 || day > days) return <div className={styles.blank} key={index} />;
                const date = key(new Date(year, number - 1, day));
                const rows = byDay.get(date) || [];
                return <button className={styles.day} type="button" key={date} data-today={date === today}
                    aria-pressed={selectedDate === date} aria-controls={detailsId}
                    aria-label={`${new Date(year, number - 1, day).toLocaleDateString(undefined, { dateStyle: 'full' })}, ${rows.length} items`}
                    onClick={() => setSelection(date)}>
                    <span className={styles.date}>{day}</span>
                    <span className={styles.lines} aria-hidden="true">
                        {rows.slice(0, 4).map(item => <span key={item.kind + item.id} data-kind={calendarKind(item)} data-completed={item.completed} />)}
                        {rows.length > 4 && <span className={styles.overflow} />}
                    </span>
                </button>;
            })}
        </div> : !loaded ? <CalendarEntriesLoading agenda /> : <div className={styles.agenda}>{[...byDay.entries()].map(([date, rows]) => <section key={date}><h3>{new Date(date + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</h3>{renderItems(rows)}</section>)}</div>}
        {loaded && !loaded.error && !items.length && <p className={styles.empty}>No matching items this month.</p>}
        {view === 'month' && <section id={detailsId} className={styles.selectedDay} aria-label="Selected date events">
            <header><h3 aria-live="polite">{selectedTitle}</h3><span>{(byDay.get(selectedDate) || []).length} items</span></header>
            {!loaded ? <CalendarEntriesLoading /> : loaded.error ? <p>Items could not be loaded. Use Retry above.</p>
                : byDay.get(selectedDate)?.length ? renderItems(byDay.get(selectedDate)) : <p>No matching items on this date.</p>}
        </section>}
        <p className={styles.hint}>Select a date to see its items below.</p>
        {syncOpen && <CalendarSubscription onClose={() => setSyncOpen(false)} />}
    </section>;
}

