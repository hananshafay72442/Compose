import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import NotificationIcon from '../../components/icons/NotificationIcon';
import { useNotifications } from './NotificationProvider';
import { useAccount } from '../account/AccountContext';
import { formatEventTime } from '../events/eventTime';
import styles from './Notifications.module.css';

export default function NotificationBell() {
    const { notifications, unread, loading, error, refresh, read, nextCursor, more } = useNotifications();
    const { settings } = useAccount();
    const [open, setOpen] = useState(false);
    const root = useRef(null), trigger = useRef(null);
    useEffect(() => {
        if (!open) return;
        const outside = event => { if (!root.current?.contains(event.target)) setOpen(false); };
        const escape = event => { if (event.key === 'Escape') { setOpen(false); trigger.current?.focus(); } };
        document.addEventListener('mousedown', outside); document.addEventListener('keydown', escape);
        return () => { document.removeEventListener('mousedown', outside); document.removeEventListener('keydown', escape); };
    }, [open]);
    return <div className={styles.bellWrap} ref={root}>
        <button ref={trigger} type="button" className={styles.bell} aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`} aria-expanded={open} aria-controls="notification-inbox" onClick={() => { setOpen(value => !value); if (!open) refresh(); }}><NotificationIcon />{unread > 0 && <span>{unread > 99 ? '99+' : unread}</span>}</button>
        {open && <section className={styles.inbox} id="notification-inbox" aria-label="Notification inbox"><header><h2>Your notifications</h2><button type="button" onClick={() => read()} disabled={!unread}>Mark all read</button></header>
            {error && <p className={styles.error} role="alert">{error} <button type="button" onClick={refresh}>Retry</button></p>}
            {loading ? <p className={styles.empty}>Loading reminders…</p> : !notifications.length ? <p className={styles.empty}>You’re all caught up. Event reminders will appear here.</p> : <ul>{notifications.map(row => <li key={row.id} data-unread={!row.read}><Link to={row.url} onClick={() => { read(row.id); setOpen(false); }}><strong>{row.title}</strong><span>{row.kind === 'hour' ? 'Room reminder' : 'Your reminder'} · {row.roomName}</span><time dateTime={row.startsAt}>{formatEventTime(row.startsAt, settings?.timezone)}</time></Link></li>)}</ul>}
            {nextCursor && <button type="button" className={styles.loadMore} onClick={more}>Earlier reminders</button>}
            <footer><Link to="/dashboard/settings" onClick={() => setOpen(false)}>Notification settings ↗</Link></footer>
        </section>}
    </div>;
}
