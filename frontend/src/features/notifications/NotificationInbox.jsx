import { Link } from 'react-router';
import { useNotifications } from './NotificationProvider';
import { useAccount } from '../account/AccountContext';
import { formatEventTime } from '../events/eventTime';
import styles from './Notifications.module.css';

export default function NotificationInbox({ page = false, onOpenLink, backLink }) {
    const { notifications, unread, loading, error, refresh, read, nextCursor, more } = useNotifications();
    const { settings } = useAccount();
    const Heading = page ? 'h1' : 'h2';
    return <section className={page ? styles.inboxPage : styles.inbox}
        id={page ? undefined : 'notification-inbox'} aria-labelledby="notification-heading">
        <header>
            {backLink}
            <Heading id="notification-heading">{page ? 'Notifications' : 'Your notifications'}</Heading>
            <button type="button" onClick={() => read()} disabled={!unread}>Mark all read</button>
        </header>
        {error && <p className={styles.error} role="alert">{error} <button type="button" onClick={refresh}>Retry</button></p>}
        {loading ? <p className={styles.empty}>Loading notifications…</p>
            : !notifications.length ? <p className={styles.empty}>You’re all caught up.</p>
            : <ul>{notifications.map(row => <li key={row.id} data-unread={!row.read}>
                <Link to={row.url} onClick={() => { read(row.id); onOpenLink?.(); }}>
                    <strong>{row.title}{row.count > 1 ? ` · +${row.count - 1}` : ''}</strong>
                    <span>{row.label} · {row.roomName}</span>
                    <time dateTime={row.startsAt || row.createdAt}>{formatEventTime(row.startsAt || row.createdAt, settings?.timezone)}</time>
                </Link>
                {row.read && <button type="button" className={styles.markUnread} onClick={() => read(row.id, false)}
                    aria-label={`Mark ${row.title} as unread`}>Mark unread</button>}
            </li>)}</ul>}
        {nextCursor && <button type="button" className={styles.loadMore} onClick={more}>Earlier notifications</button>}
        <footer><Link to="/dashboard/settings" onClick={onOpenLink}>Notification settings ↗</Link></footer>
    </section>;
}
