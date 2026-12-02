import { useEffect, useId, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../../api';
import CalendarSubscription from './CalendarSubscription';
import styles from './RoomCalendar.module.css';

const key = date => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

export default function RoomCalendar({ room }) {
    const [month, setMonth] = useState(() => key(new Date()).slice(0, 7));
    const [state, setState] = useState(null);
    const [selection, setSelection] = useState(() => key(new Date()));
    const detailsId = useId();
    const [syncOpen, setSyncOpen] = useState(false);
    const [view, setView] = useState('month');
    const [filter, setFilter] = useState('all');
    const [completed, setCompleted] = useState(true);
    const [retry, setRetry] = useState(0);
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const [year, number] = month.split('-').map(Number);
    const first = new Date(year, number - 1, 1);
    const days = new Date(year, number, 0).getDate();
    const offset = (first.getDay() + 6) % 7;
    const today = key(new Date());
    useEffect(() => {
        const controller = new AbortController();
        let running = false;
        async function refresh() {
            if (running || controller.signal.aborted) return;
            running = true;
            try {
                const data = await api(`/room/${room.token}/calendar?${new URLSearchParams({ month, zone })}`, { signal: controller.signal });
                if (!controller.signal.aborted) setState({ month, token: room.token, items: data.items });
            } catch (error) {
                if (!controller.signal.aborted) setState(current => ({ month, token: room.token, items: current?.month === month && current?.token === room.token ? current.items : [], error: error.message }));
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
    }, [month, room.token, zone, retry]);
    const loaded = state?.month === month && state?.token === room.token ? state : null;
    const items = (loaded?.items || []).filter(item => (filter === 'all' || item.kind === filter) && (completed || !item.completed));
    const byDay = new Map();
    for (const item of items) {
        const date = key(new Date(item.at));
        if (!byDay.has(date)) byDay.set(date, []);
        byDay.get(date).push(item);
    }
    const selectedDate = selection?.startsWith(month + '-') ? selection : month === today.slice(0, 7) ? today : month + '-01';
    const selectedTitle = new Date(selectedDate + 'T12:00:00').toLocaleDateString(undefined, { dateStyle: 'full' });
    function move(by) { setMonth(key(new Date(year, number - 1 + by, 1)).slice(0, 7)); }
    const renderItems = rows => <ul className={styles.entries}>{rows.map(item => <li key={item.kind + item.id} data-completed={item.completed} data-kind={item.kind}>
        <Link to={item.url}><time dateTime={item.at}>{clock.format(new Date(item.at))}</time><span><strong>{item.title}</strong><small>{item.category === 'deadline' ? 'Deadline' : item.category}{item.completed ? ' · Completed' : ''}</small></span></Link>
    </li>)}</ul>;
    return <section className={styles.page} aria-label="Shared calendar">
        <header className={styles.header}><div><h2>Calendar</h2><p>{room.roomName} · {zone.replaceAll('_', ' ')}</p></div>
            <button type="button" onClick={() => setSyncOpen(true)}>Google Calendar ↗</button></header>
        <div className={styles.toolbar}>
            <div className={styles.navigation}><button type="button" aria-label="Previous month" onClick={() => move(-1)}>‹</button>
                <button type="button" onClick={() => { setMonth(today.slice(0, 7)); setSelection(today); }}>Today</button>
                <button type="button" aria-label="Next month" onClick={() => move(1)}>›</button></div>
            <label className={styles.month}><span>{first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</span><input type="month" aria-label="Choose month" value={month} min="2000-01" max="2200-12" onChange={e => { if (/^(20\d{2}|21\d{2}|2200)-(0[1-9]|1[0-2])$/.test(e.target.value)) setMonth(e.target.value); }} /></label>
            <div className={styles.views} aria-label="Calendar view">{['month', 'agenda'].map(mode => <button key={mode} type="button" aria-pressed={view === mode} onClick={() => setView(mode)}>{mode === 'month' ? 'Month' : 'Agenda'}</button>)}</div>
        </div>
        <div className={styles.filters}><label>Show <select value={filter} onChange={e => setFilter(e.target.value)}><option value="all">All items</option><option value="deadline">Deadlines</option><option value="task">Tasks</option></select></label>
            <label><input type="checkbox" checked={completed} onChange={e => setCompleted(e.target.checked)} /> Completed</label><span>{items.length} items</span></div>
        {!loaded && <p role="status">Loading calendar…</p>}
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
                        {rows.slice(0, 4).map(item => <span key={item.kind + item.id} data-kind={item.kind} data-completed={item.completed} />)}
                        {rows.length > 4 && <span className={styles.overflow} />}
                    </span>
                </button>;
            })}
        </div> : <div className={styles.agenda}>{[...byDay.entries()].map(([date, rows]) => <section key={date}><h3>{new Date(date + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</h3>{renderItems(rows)}</section>)}</div>}
        {loaded && !loaded.error && !items.length && <p className={styles.empty}>No matching deadlines or tasks this month.</p>}
        {view === 'month' && <section id={detailsId} className={styles.selectedDay} aria-label="Selected date events">
            <header><h3 aria-live="polite">{selectedTitle}</h3><span>{(byDay.get(selectedDate) || []).length} items</span></header>
            {!loaded ? <p role="status">Loading items…</p> : loaded.error ? <p>Items could not be loaded. Use Retry above.</p>
                : byDay.get(selectedDate)?.length ? renderItems(byDay.get(selectedDate)) : <p>No matching items on this date.</p>}
        </section>}
        <p className={styles.hint}>Select a date to see every item below. Times use your device’s time zone.</p>
        {syncOpen && <CalendarSubscription room={room} onClose={() => setSyncOpen(false)} />}
    </section>;
}

