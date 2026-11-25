import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { api } from '../../api';
import { useAccount } from '../account/AccountContext';
import EventsPanel from '../events/EventsPanel';
import DeadlinesPanel from '../deadlines/DeadlinesPanel';
import Skeleton from '../../components/Skeleton';
import { formatEventTime } from '../events/eventTime';
import styles from './SchedulePanel.module.css';

export default function DeadlineHub({ room, startCreating = false }) {
    const [params, setParams] = useSearchParams();
    const { settings } = useAccount();
    const legacy = params.get('view');
    const requested = params.get('scheduleType') || (params.has('deadline') ? 'deadlines' : params.has('event') || legacy === 'events' ? 'events' : 'all');
    const type = ['all','events','deadlines'].includes(requested) ? requested : 'all';
    const token = room?.token || params.get('roomToken') || '';
    const [state, setState] = useState(null);
    const [error, setError] = useState('');
    const [attempt, setAttempt] = useState(0);
    const [moreBusy, setMoreBusy] = useState(false);
    const query = new URLSearchParams({ limit: '50' });
    if (token) query.set('roomToken', token);
    if (type !== 'all') query.set('kind', type === 'events' ? 'event' : 'deadline');
    const path = '/events/schedule?' + query;
    const data = state?.path === path ? state.data : null;

    useEffect(() => {
        const controller = new AbortController();
        let busy = false;
        async function refresh() {
            if (busy || controller.signal.aborted) return;
            busy = true;
            try {
                const result = await api(path, {signal: controller.signal});
                if (!controller.signal.aborted) {
                    setState({path, data: result}); setError('');
                }
            } catch (err) { if (!controller.signal.aborted) setError(err.message); }
            finally { busy = false; }
        }
        refresh();
        const timer = setInterval(() => { if (!document.hidden) refresh(); }, 30000);
        window.addEventListener('compose:events-changed', refresh);
        return () => { controller.abort(); clearInterval(timer); window.removeEventListener('compose:events-changed', refresh); };
    }, [path, attempt]);

    const navigate = useCallback((next, nextToken = token, item = null, create = false) => {
        const search = new URLSearchParams(params);
        search.set('scheduleType', next);
        if (room) search.set('view', 'deadlines');
        else if (nextToken) search.set('roomToken', nextToken);
        else search.delete('roomToken');
        for (const key of ['event','deadline','create']) search.delete(key);
        if (item) search.set(item.kind, String(item.id));
        if (create) search.set('create', '1');
        setParams(search, {preventScrollReset: true});
    }, [params, room, setParams, token]);

    async function more() {
        setMoreBusy(true);
        try {
            const result = await api(path + '&offset=' + data.nextOffset);
            setState(current => current?.path === path ? {path, data:{...result, items:[...current.data.items,...result.items]}} : current);
        } catch (err) { setError(err.message); }
        finally { setMoreBusy(false); }
    }

    const chosenRoom = room || data?.rooms.find(row => row.token === token);
    const creating = startCreating || params.get('create') === '1';
    return <section className={styles.page} aria-label="Deadlines">
        <header className={styles.heading}><h1>Deadlines</h1><p>Manage due dates, meetings and milestones in one place.</p></header>
        <div className={styles.controls}>
            <nav className={styles.filters} aria-label="Deadline type">
                {['all','events','deadlines'].map(value => <button key={value} type="button" aria-pressed={type === value}
                    onClick={() => navigate(value)}>{value === 'all' ? 'All' : value === 'events' ? 'Events' : 'Due dates'}</button>)}
            </nav>
            {!room && <label className={styles.scope}>Room <select value={token} onChange={event => navigate(type,event.target.value)}>
                <option value="">All rooms</option>{data?.rooms.map(row => <option key={row.token} value={row.token}>{row.name}</option>)}
            </select></label>}
        </div>
        {type === 'all' && <div className={styles.quickActions}><button type="button" onClick={() => navigate('deadlines', token, null, Boolean(chosenRoom && !chosenRoom.archived))}>+ New deadline</button><button type="button" onClick={() => navigate('events', token, null, true)}>+ New event</button></div>}
        {type === 'events' ? <EventsPanel key={token + ':' + creating} roomToken={token} startCreating={creating} embedded />
            : type === 'deadlines' && chosenRoom ? <DeadlinesPanel key={chosenRoom.id + ':' + creating} roomId={chosenRoom.id} readOnly={chosenRoom.archived} startCreating={creating} embedded />
            : <>
                {type === 'deadlines' && <p className={styles.hint}>Choose a room to create deadlines or view completed work, or open an item below.</p>}
                {error && <p role="alert" className={styles.error}>{error} <button type="button" onClick={() => { setError(''); setAttempt(n => n+1); }}>Retry</button></p>}
                {!data && !error ? <Skeleton kind="workspace" /> : data && !data.items.length ? <p className={styles.empty}>No upcoming events or open deadlines.</p> : data && <div className={styles.list}>
                    {data.items.map(item => <button type="button" className={styles.row} key={item.kind+'-'+item.id}
                        onClick={() => navigate(item.kind === 'event' ? 'events' : 'deadlines', item.roomToken, item)}>
                        <span className={styles.kind}>{item.kind === 'event' ? 'Event' : 'Deadline'}</span>
                        <span className={styles.body}><strong>{item.title}</strong><small>{item.roomName} · {formatEventTime(item.at,settings?.timezone)}</small></span>
                        {item.overdue && <span className={styles.overdue}>Overdue</span>}
                        <span aria-hidden="true">↗</span>
                    </button>)}
                </div>}
                {data?.nextOffset != null && <button type="button" className={styles.more} disabled={moreBusy} onClick={more}>{moreBusy?'Loading…':'Load more'}</button>}
                <div className={styles.hint}>Use Events or Due dates to manage past and completed items. {!room && !data?.rooms.length && <Link to="/dashboard/rooms">Go to rooms</Link>}</div>
            </>}
    </section>;
}
