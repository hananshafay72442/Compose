import { NavLink } from 'react-router';
import styles from './Sidebar.module.css';

import DashboardIcon from '../../components/icons/DashboardIcon';

export default function Sidebar({ user, className = '' }) {
    return (
        <aside className={`${styles.sidebar} ${className}`}>
            <nav className={styles.navigation} aria-label="Dashboard navigation">
                <NavLink to="/dashboard" end className={styles.link}>
                    <DashboardIcon />
                    <span>Dashboard</span>
                </NavLink>

                <NavLink to="/dashboard/rooms" className={styles.link}>
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                        <rect x="4" y="3" width="16" height="18" rx="2" />
                        <path d="M9 21V7h6v14M12 13h.01" />
                    </svg>
                    <span>Rooms</span>
                </NavLink>

                <NavLink to="/dashboard/settings" className={styles.link}>
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="m9 3-.5 3-2 1.2-2.8-1-3 5.2L3 13.3v2.4l-2.3 1.9 3 5.2 2.8-1 2 1.2.5 3h6l.5-3 2-1.2 2.8 1 3-5.2-2.3-1.9v-2.4l2.3-1.9-3-5.2-2.8 1-2-1.2L15 3Z"
                            transform="translate(2 0) scale(.83)" />
                        <circle cx="12" cy="12" r="3" />
                    </svg>
                    <span>Settings</span>
                </NavLink>
            </nav>

            <nav className={styles.bottomNavigation} aria-label="Account navigation">
                <NavLink to="/dashboard/support" className={styles.link}>
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                        <circle cx="12" cy="12" r="9" />
                        <circle cx="12" cy="12" r="4" />
                        <path d="m5.6 5.6 3.6 3.6m5.6 5.6 3.6 3.6m0-12.8-3.6 3.6m-5.6 5.6-3.6 3.6" />
                    </svg>
                    <span>Support</span>
                </NavLink>

                <NavLink to="/dashboard/notifications" className={styles.link}>
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4M12 2V1" />
                    </svg>
                    <span>Notification</span>
                </NavLink>

                <NavLink to="/dashboard/profile" className={styles.link}>
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                        <circle cx="12" cy="12" r="9" />
                        <circle cx="12" cy="9" r="3" />
                        <path d="M5.5 18a7 7 0 0 1 13 0" />
                    </svg>
                    <span>{user.name}</span>
                </NavLink>
            </nav>
        </aside>
    );
}