import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../../api';
import { SkeletonBar } from '../../components/Skeleton';
import { useAccount } from '../../features/account/AccountContext';
import { formatEventTime } from '../../features/events/eventTime';
import styles from './DashboardPage.module.css';
import roomsIllustration from '../../assets/images/empty-state-art.svg';

function ActivitySection({ title, subtitle, kind, items = [], loading, empty, zone }) {
    const [selectedId, setSelectedId] = useState(null);
    const selectedIndex = items.findIndex(item => item.id === selectedId);
    const index = selectedIndex < 0 ? 0 : selectedIndex;
    const item = items[index];

    function browse(direction) {
        setSelectedId(items[(index + direction + items.length) % items.length].id);
    }

    const when = item && (kind === 'announcements' ? item.createdAt : kind === 'events' ? item.startsAt : item.dueAt);
    const target = item && (kind === 'events' ? `/dashboard/events?event=${item.id}` : `/dashboard/rooms/${encodeURIComponent(item.roomToken)}`);

    return <section className={styles.activitySection} aria-label={title}>
        <header className={styles.sectionHeading}>
            <div><h2>{title}</h2><p>{subtitle}</p></div>
            {kind === 'events' && <Link to="/dashboard/events">View all ↗</Link>}
        </header>
        {loading ? <div className={styles.loadingRow} role="status" aria-label={`Loading dashboard ${kind}`}>
            <SkeletonBar width="75%" height={15} />
            <SkeletonBar width="40%" height={11} />
            <SkeletonBar width="60%" height={11} />
        </div> : !item ? <p className={styles.empty}>{empty}</p> : <div className={styles.previewRow}>
            {items.length > 1 && <button type="button" className={styles.browseButton} aria-label={`Previous ${title.toLowerCase()}`} onClick={() => browse(-1)}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 7-5 5 5 5" /></svg>
            </button>}
            <div className={styles.previewContent} aria-live="polite" aria-atomic="true">
                <Link className={styles.activityLink} to={target}>
                    <div className={styles.itemHeading}>
                        <h3 title={item.title}>{item.title}</h3>
                        {kind === 'deadlines' && item.overdue && <span className={styles.overdue}>Overdue</span>}
                    </div>
                    <span className={styles.roomName} title={item.roomName}>{item.roomName}</span>
                    {kind === 'announcements' && <p className={styles.excerpt}>{item.announcement}</p>}
                    <time className={styles.when} dateTime={when}>
                        {kind === 'deadlines' ? 'Due ' : ''}{formatEventTime(when, zone)}
                        {kind === 'events' ? ` · ${item.durationMinutes} min` : ''}
                    </time>
                </Link>
            </div>
            {items.length > 1 && <button type="button" className={styles.browseButton} aria-label={`Next ${title.toLowerCase()}`} onClick={() => browse(1)}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m10 7 5 5-5 5" /></svg>
            </button>}
        </div>}
        {items.length > 1 && !loading && <span className={styles.previewCount}>{index + 1} / {items.length}</span>}
    </section>;
}

export default function DashboardPage() {
    const { settings } = useAccount();
    const [data, setData] = useState(null);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(true);
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        let busy = false;
        async function load() {
            if (busy || controller.signal.aborted) return;
            busy = true;
            try {
                const result = await api('/dashboard/overview', { signal: controller.signal });
                if (!controller.signal.aborted) { setData(result); setError(''); }
            } catch (err) {
                if (!controller.signal.aborted) {
                    if (err.status === 401 || err.status === 403) setData(null);
                    setError(err.message || 'Could not load your dashboard.');
                }
            } finally {
                busy = false;
                if (!controller.signal.aborted) setLoading(false);
            }
        }
        setLoading(true);
        load();
        const refresh = () => { if (!document.hidden) load(); };
        const timer = setInterval(refresh, 30000);
        document.addEventListener('visibilitychange', refresh);
        return () => { controller.abort(); clearInterval(timer); document.removeEventListener('visibilitychange', refresh); };
    }, [attempt]);

    return <section className={styles.dashboard} aria-label="Dashboard">
        {error && <p className={styles.error} role="alert">{error} <button type="button" onClick={() => setAttempt(value => value + 1)}>Retry</button></p>}

        {(data || loading) && <div className={styles.activityGrid}>
            <ActivitySection title="Announcements" subtitle="Latest room updates" kind="announcements"
                items={data?.announcements} loading={!data && loading} empty="No announcements yet." zone={settings?.timezone} />
            <ActivitySection title="Upcoming events" subtitle="Next on your calendar" kind="events"
                items={data?.events} loading={!data && loading} empty="No upcoming events." zone={settings?.timezone} />
            <ActivitySection title="Deadlines" subtitle="Open work, nearest due first" kind="deadlines"
                items={data?.deadlines} loading={!data && loading} empty="No open deadlines." zone={settings?.timezone} />
        </div>}

        <div className={styles.emptyState}>
            <img src={roomsIllustration} alt="" />
            <h2>Your next idea needs a room</h2><p>Create a room or join your team.</p>
            <div className={styles.actions}>
                <Link className={styles.newButton} to="/dashboard/rooms/new" aria-label="Create room">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                        <rect x="3" y="3" width="18" height="18" rx="4" />
                        <path d="M12 7v10M7 12h10" />
                    </svg>
                    New
                </Link>
                <Link className={styles.joinButton} to="/dashboard/rooms/join" aria-label="Join room">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M14 4h6v16h-6M3 12h12m-5-5 5 5-5 5" />
                    </svg>
                    Join
                </Link>
            </div>
        </div>
    </section>;
}


