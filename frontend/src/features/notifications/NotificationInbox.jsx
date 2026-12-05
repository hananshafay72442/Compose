import { Link } from 'react-router';
import { useNotifications } from './NotificationProvider';
import { useAccount } from '../account/AccountContext';
import NotificationItem from './NotificationItem';
import styles from './Notifications.module.css';

export default function NotificationInbox({ page = false, onOpenLink, backLink }) {
    const { notifications, unread, loading, error, refresh, read, dismiss, nextCursor, more } = useNotifications();
    const { settings } = useAccount();
    const Heading = page ? 'h1' : 'h2';
    return <section className={page ? styles.inboxPage : styles.inbox}
        id={page ? undefined : 'notification-inbox'} aria-labelledby="notification-heading">
        <header>
            {backLink}
            <Heading id="notification-heading">{page ? 'Notifications' : 'Your notifications'}</Heading>
            <button type="button" className={styles.readAll} onClick={() => read()} disabled={!unread} aria-label="Mark all notifications as read" title="Mark all as read">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m2 12 4 4L16 6m-6 10 4 4L24 10" transform="translate(0 -2) scale(.95)" /></svg>
            </button>
        </header>
        {error && <p className={styles.error} role="alert">{error} <button type="button" onClick={refresh}>Retry</button></p>}
        {loading ? <p className={styles.empty} data-startup-pending="true">Loading notifications…</p>
            : !notifications.length ? <p className={styles.empty}>You’re all caught up.</p>
            : <ul>{notifications.map(row => <NotificationItem key={row.id} row={row} timezone={settings?.timezone} read={read} dismiss={dismiss} onOpenLink={onOpenLink} />)}</ul>}
        {nextCursor && <button type="button" className={styles.loadMore} onClick={more}>Earlier notifications</button>}
        <footer><Link to="/dashboard/settings" onClick={onOpenLink}>Notification settings</Link></footer>
    </section>;
}
