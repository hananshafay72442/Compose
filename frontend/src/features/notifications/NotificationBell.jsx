import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import NotificationIcon from '../../components/icons/NotificationIcon';
import { useNotifications } from './NotificationProvider';
import { useAccount } from '../account/AccountContext';
import { formatEventTime } from '../events/eventTime';
import styles from './Notifications.module.css';

export default function NotificationBell({ placement = 'top' }) {
    const bottom = placement === 'bottom';
    const { notifications, unread, loading, error, refresh, read, nextCursor, more } = useNotifications();
    const { settings } = useAccount();
    const [open, setOpen] = useState(false);
    const root = useRef(null), trigger = useRef(null);
    useEffect(() => {
        if (!open) return;
        const outside = event => { if (!root.current?.contains(event.target)) setOpen(false); };
        const escape = event => { if (event.key === 'Escape') { setOpen(false); trigger.current?.focus(); } };
        document.addEventListener('pointerdown', outside); document.addEventListener('keydown', escape);
        return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
    }, [open]);
    return <div className={`${styles.bellWrap} ${bottom ? styles.bottomBellWrap : ''} `} data-bottom-notifications={bottom ? true : undefined} ref={root}>
        <button ref={trigger} type="button" className={bottom ? styles.bottomBell : styles.bell} aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`} aria-expanded={open} aria-controls="notification-inbox" onClick={() => { setOpen(value => !value); if (!open) refresh(); }}>{bottom ? <><span className={styles.bottomIcon}><NotificationIcon />{unread > 0 && <span className={styles.bottomBadge}>{unread > 99 ? '99+' : unread}</span>}</span><span className={styles.bottomLabel}>Notifications</span></> : <><NotificationIcon />{unread > 0 && <span>{unread > 99 ? '99+' : unread}</span>}</>}</button>
        {open && <section className={`${styles.inbox} ${bottom ? styles.bottomInbox : ''}`} id="notification-inbox" aria-label="Notification inbox"><header><h2>Your notifications</h2><button type="button" onClick={() => read()} disabled={!unread}>Mark all read</button></header>
            {error && <p className={styles.error} role="alert">{error} <button type="button" onClick={refresh}>Retry</button></p>}
            {loading ? <p className={styles.empty}>Loading notifications…</p> : !notifications.length ? <p className={styles.empty}>You’re all caught up.</p> : <ul>{notifications.map(row => <li key={row.id} data-unread={!row.read}>
                <Link to={row.url} onClick={() => { read(row.id); setOpen(false); }}>
                    <strong>{row.title}{row.count > 1 ? ` · +${row.count - 1}` : ''}</strong>
                    <span>{row.label} · {row.roomName}</span>
                    <time dateTime={row.startsAt || row.createdAt}>{formatEventTime(row.startsAt || row.createdAt, settings?.timezone)}</time>
                </Link>
                {row.read && <button type="button" className={styles.markUnread} onClick={() => read(row.id, false)}
                    aria-label={`Mark ${row.title} as unread`}>Mark unread</button>}
            </li>)}</ul>}
            {nextCursor && <button type="button" className={styles.loadMore} onClick={more}>Earlier notifications</button>}
            <footer><Link to="/dashboard/settings" onClick={() => setOpen(false)}>Notification settings ↗</Link></footer>
        </section>}
    </div>;
}
