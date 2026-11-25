import { NavLink } from 'react-router';
import DashboardIcon from '../../components/icons/DashboardIcon.jsx';
import RoomsIcon from '../../components/icons/RoomsIcon.jsx';
import CalendarIcon from '../../components/icons/CalendarIcon.jsx';
import SettingsIcon from '../../components/icons/SettingsIcon.jsx';
import ProfileIcon from '../../components/icons/ProfileIcon.jsx';
import styles from './MobileBottomNav.module.css';

const destinations = [
    { to: '/dashboard', label: 'Dashboard', Icon: DashboardIcon, end: true },
    { to: '/dashboard/rooms', label: 'Rooms', Icon: RoomsIcon },
    { to: '/dashboard/events', label: 'Events', Icon: CalendarIcon },
    { to: '/dashboard/settings', label: 'Settings', Icon: SettingsIcon },
    { to: '/dashboard/profile', label: 'Profile', Icon: ProfileIcon },
];

export default function MobileBottomNav() {
    return (
        <nav className={styles.bar} aria-label="Dashboard navigation" data-mobile-bottom-nav>
            {destinations.map(({ to, label, Icon, end }) => (
                <NavLink key={to} to={to} end={end} className={styles.tab}>
                    <span className={styles.icon}><Icon /></span>
                    <span className={styles.label}>{label}</span>
                </NavLink>
            ))}
        </nav>
    );
}
