import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import NotificationIcon from '../../components/icons/NotificationIcon';
import { useNotifications } from './NotificationProvider';
import NotificationInbox from './NotificationInbox';
import styles from './Notifications.module.css';

export default function NotificationBell({ placement = 'top' }) {
    const { unread, refresh } = useNotifications();
    const { pathname } = useLocation();
    const [open, setOpen] = useState(false);
    const root = useRef(null), trigger = useRef(null);
    const label = `Notifications${unread ? `, ${unread} unread` : ''}`;
    const count = unread > 99 ? '99+' : unread;
    const pageLink = { to: '/dashboard/notifications', state: { fromInboxTrigger: true }, 'aria-label': label };

    useEffect(() => {
        if (!open) return;
        const outside = event => { if (!root.current?.contains(event.target)) setOpen(false); };
        const escape = event => { if (event.key === 'Escape') { setOpen(false); trigger.current?.focus(); } };
        document.addEventListener('pointerdown', outside); document.addEventListener('keydown', escape);
        return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
    }, [open]);

    if (placement === 'bottom') {
        return <Link {...pageLink} className={styles.bottomBell}
            aria-current={pathname === pageLink.to ? 'page' : undefined}>
            <span className={styles.bottomIcon}><NotificationIcon />{unread > 0 && <span className={styles.bottomBadge}>{count}</span>}</span>
            <span className={styles.bottomLabel}>Notifications</span>
        </Link>;
    }
    return <div className={styles.bellWrap} ref={root}>
        <Link {...pageLink} className={`${styles.bell} ${styles.mobileBell}`}><NotificationIcon />
            {unread > 0 && <span>{count}</span>}
        </Link>
        <div className={styles.desktopBell} data-placement={placement}>
            <button ref={trigger} type="button" className={styles.bell} aria-label={label}
                aria-expanded={open} aria-controls="notification-inbox" onClick={() => { setOpen(!open); if (!open) refresh(); }}>
                <NotificationIcon />{unread > 0 && <span>{count}</span>}
            </button>
            {open && <NotificationInbox onOpenLink={() => setOpen(false)} />}
        </div>
    </div>;
}
