import { Link, NavLink, useMatch } from 'react-router';
import DashboardIcon from '../../components/icons/DashboardIcon.jsx';
import RoomsIcon from '../../components/icons/RoomsIcon.jsx';
import CalendarIcon from '../../components/icons/CalendarIcon.jsx';
import ProfileAvatar from '../../features/account/avatars/ProfileAvatar';
import { useAccount } from '../../features/account/AccountContext';
import RoomGlyph from '../../features/rooms/avatars/RoomGlyph';
import styles from './MobileBottomNav.module.css';

function MoellimIcon() { return <RoomGlyph type="university" />; }

const destinations = [
    { to: '/dashboard', label: 'Dashboard', Icon: DashboardIcon, end: true },
    { to: '/dashboard/rooms', label: 'Rooms', Icon: RoomsIcon },
    { to: '/dashboard/deadlines', label: 'Deadlines', Icon: CalendarIcon },
    { to: '/dashboard/moellim', label: 'Moellim', Icon: MoellimIcon },
];

export default function MobileBottomNav() {
    const account = useAccount();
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
            <Link to="/dashboard/profile" className={styles.tab} aria-current={profile || settings ? 'page' : undefined}>
                <span className={styles.icon}><ProfileAvatar avatar={account?.user?.avatar} name={account?.user?.name} className={styles.profileAvatar} /></span>
                <span className={styles.label}>Profile</span>
            </Link>
        </nav>
    );
}
