import NotificationBell from '../../features/notifications/NotificationBell';
import { GlobalSearchButton } from '../../features/search/GlobalSearch';
import styles from './Topbar.module.css';

export default function Topbar({ showNotifications }) {
    return <header className={styles.topbar}>
        <GlobalSearchButton field />
        {showNotifications && <NotificationBell placement="toolbar" />}
    </header>;
}
