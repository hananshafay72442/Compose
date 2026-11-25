import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useNotifications } from './NotificationProvider';
import NotificationInbox from './NotificationInbox';
import styles from './Notifications.module.css';

export default function NotificationsPage() {
    const { refresh } = useNotifications();
    const { state } = useLocation();
    const navigate = useNavigate();
    useEffect(() => { refresh(); }, [refresh]);
    const backLink = <button type="button" className={styles.back} aria-label="Back"
        onClick={() => state?.fromInboxTrigger ? navigate(-1) : navigate('/dashboard', { replace: true })}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
            strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 12H4m6 6-6-6 6-6" /></svg>
    </button>;
    return <NotificationInbox page backLink={backLink} />;
}
