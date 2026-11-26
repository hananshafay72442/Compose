import { NavLink } from 'react-router';
import styles from './Sidebar.module.css';

import DashboardIcon from '../../components/icons/DashboardIcon.jsx';
import RoomsIcon from '../../components/icons/RoomsIcon.jsx'
import SettingsIcon from '../../components/icons/SettingsIcon.jsx';
import supportGuide from '../../pages/support/support-guide.webp';
import SupportIcon from '../../components/icons/SupportIcon.jsx';
import CalendarIcon from '../../components/icons/CalendarIcon.jsx';
import ProfileAvatar from '../../features/account/avatars/ProfileAvatar';

export default function Sidebar({ user, className = '', children }) {
    return (
        <aside className={`${styles.sidebar} ${className}`}>
            {children}
            <nav className={styles.navigation} aria-label="Dashboard navigation">
                <NavLink to="/dashboard" end className={styles.link}>
                    <DashboardIcon />
                    <span>Dashboard</span>
                </NavLink>

                <NavLink to="/dashboard/rooms" className={styles.link}>
                    <RoomsIcon />
                    <span>Rooms</span>
                </NavLink>

                <NavLink to="/dashboard/deadlines" className={styles.link}>
                    <CalendarIcon />
                    <span>Deadlines</span>
                </NavLink>
                <NavLink to="/dashboard/university" className={styles.link}>
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m2 9 10-5 10 5-10 5L2 9Zm4 2v6c4 3 8 3 12 0v-6m4-2v8" /></svg>
                    <span>University</span>
                </NavLink>
            </nav>

            <nav className={styles.bottomNavigation} aria-label="Account navigation">
                <NavLink to="/dashboard/support" className={styles.supportCard}>
                    <img src={supportGuide} alt="" className={styles.supportArt} />
                    <span className={styles.supportButton}><SupportIcon /><span>Support</span><span aria-hidden="true">→</span></span>
                </NavLink>

                <div className={styles.accountLinks}>
                    <NavLink to="/dashboard/settings" className={styles.link}>
                        <SettingsIcon />
                        <span>Settings</span>
                    </NavLink>

                    <NavLink to="/dashboard/profile" className={styles.link}>
                        <ProfileAvatar avatar={user.avatar} name={user.name} />
                        <span>{user.name}</span>
                    </NavLink>
                </div>
            </nav>
        </aside>
    );
}
