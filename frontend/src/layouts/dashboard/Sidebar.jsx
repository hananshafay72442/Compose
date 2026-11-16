import { NavLink } from 'react-router';
import styles from './Sidebar.module.css';

import DashboardIcon from '../../components/icons/DashboardIcon.jsx';
import RoomsIcon from '../../components/icons/RoomsIcon.jsx'
import SettingsIcon from '../../components/icons/SettingsIcon.jsx';
import SupportIcon from '../../components/icons/SupportIcon.jsx';
import NotificationIcon from '../../components/icons/NotificationIcon.jsx';
import ProfileIcon from '../../components/icons/ProfileIcon.jsx';

export default function Sidebar({ user, className = '' }) {
    return (
        <aside className={`${styles.sidebar} ${className}`}>
            <nav className={styles.navigation} aria-label="Dashboard navigation">
                <NavLink to="/dashboard" end className={styles.link}>
                    <DashboardIcon />
                    <span>Dashboard</span>
                </NavLink>

                <NavLink to="/dashboard/rooms" className={styles.link}>
                    <RoomsIcon />
                    <span>Rooms</span>
                </NavLink>

                <NavLink to="/dashboard/settings" className={styles.link}>
                    <SettingsIcon />
                    <span>Settings</span>
                </NavLink>
            </nav>

            <nav className={styles.bottomNavigation} aria-label="Account navigation">
                <NavLink to="/dashboard/support" className={styles.link}>
                    <SupportIcon />
                    <span>Support</span>
                </NavLink>

                <NavLink to="/dashboard/notifications" className={styles.link}>
                    <NotificationIcon />
                    <span>Notification</span>
                </NavLink>

                <NavLink to="/dashboard/profile" className={styles.link}>
                    <ProfileIcon />
                    <span>{user.name}</span>
                </NavLink>
            </nav>
        </aside>
    );
}