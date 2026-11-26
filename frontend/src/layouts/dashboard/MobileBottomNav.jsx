import { Link, NavLink, useLocation, useMatch } from 'react-router';
import DashboardIcon from '../../components/icons/DashboardIcon.jsx';
import RoomsIcon from '../../components/icons/RoomsIcon.jsx';
import CalendarIcon from '../../components/icons/CalendarIcon.jsx';
import ProfileAvatar from '../../features/account/avatars/ProfileAvatar';
import { useAccount } from '../../features/account/AccountContext';
import RoomGlyph from '../../features/rooms/avatars/RoomGlyph';
import styles from './MobileBottomNav.module.css';
import { mobileTabs } from './mobileTabs';

function MoellimIcon() { return <RoomGlyph type="university" />; }

const icons = { Dashboard: DashboardIcon, Rooms: RoomsIcon, Deadlines: CalendarIcon, University: MoellimIcon };

export default function MobileBottomNav() {
    const account = useAccount();
    const profile = useMatch('/dashboard/profile');
    const settings = useMatch('/dashboard/settings');
    const { pathname } = useLocation();
    const position = mobileTabs.findIndex(tab => tab.to === pathname);
    return (
        <nav className={styles.bar} aria-label="Dashboard navigation" data-mobile-bottom-nav style={{ '--mobile-tab-position': settings ? 4 : position }}>
            <span className={styles.indicator} aria-hidden="true" data-tab-indicator hidden={position < 0 && !settings} />
            {mobileTabs.slice(0, -1).map(({ to, label }) => {
                const Icon = icons[label];
                return <NavLink key={to} to={to} end={to === '/dashboard'} className={styles.tab}>
                    <span className={styles.icon}><Icon /></span>
                    <span className={styles.label}>{label}</span>
                </NavLink>;
            })}
            <Link to="/dashboard/profile" className={styles.tab} aria-current={profile || settings ? 'page' : undefined}>
                <span className={styles.icon}><ProfileAvatar avatar={account?.user?.avatar} name={account?.user?.name} className={styles.profileAvatar} /></span>
                <span className={styles.label}>Profile</span>
            </Link>
        </nav>
    );
}
