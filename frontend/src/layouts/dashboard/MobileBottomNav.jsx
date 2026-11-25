import { Link, NavLink, useLocation, useMatch } from 'react-router';
import DashboardIcon from '../../components/icons/DashboardIcon.jsx';
import RoomsIcon from '../../components/icons/RoomsIcon.jsx';
import CalendarIcon from '../../components/icons/CalendarIcon.jsx';
import ProfileIcon from '../../components/icons/ProfileIcon.jsx';
import NotificationBell from '../../features/notifications/NotificationBell';
import styles from './MobileBottomNav.module.css';

const destinations = [
    { to: '/dashboard', label: 'Dashboard', Icon: DashboardIcon, end: true },
    { to: '/dashboard/rooms', label: 'Rooms', Icon: RoomsIcon },
    { to: '/dashboard/deadlines', label: 'Deadlines', Icon: CalendarIcon },
];

export default function MobileBottomNav() {
    const { key } = useLocation();
    const profile = useMatch('/dashboard/profile');
    const settings = useMatch('/dashboard/settings');
    return (
        <nav className={styles.bar} aria-label="Dashboard navigation" data-mobile-bottom-nav>
            {destinations.map(({ to, label, Icon, end }) => (
                <NavLink key={to} to={to} end={end} className={styles.tab}>
                    <span className={styles.icon}><Icon /></span>
                    <span className={styles.label}>{label}</span>
                </NavLink>
            ))}
            <NotificationBell key={key} placement="bottom" />
            <Link to="/dashboard/profile" className={styles.tab} aria-current={profile || settings ? 'page' : undefined}>
                <span className={styles.icon}><ProfileIcon /></span>
                <span className={styles.label}>Profile</span>
            </Link>
        </nav>
    );
}
