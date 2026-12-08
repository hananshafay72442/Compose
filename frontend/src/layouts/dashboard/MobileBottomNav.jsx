import { NavLink, useLocation } from 'react-router';
import DashboardIcon from '../../components/icons/DashboardIcon.jsx';
import RoomsIcon from '../../components/icons/RoomsIcon.jsx';
import CalendarIcon from '../../components/icons/CalendarIcon.jsx';
import RoomGlyph from '../../features/rooms/avatars/RoomGlyph';
import styles from './MobileBottomNav.module.css';
import { mobileTabs } from './mobileTabs';

function MoellimIcon() { return <RoomGlyph type="university" />; }
function ChatsIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16v13H9l-5 4V4Zm4 5h8m-8 4h5" /></svg>; }
const icons = { Dashboard: DashboardIcon, Rooms: RoomsIcon, Calendar: CalendarIcon, Chats: ChatsIcon, University: MoellimIcon };

export default function MobileBottomNav() {
    const { pathname } = useLocation();
    const position = mobileTabs.findIndex(tab => tab.to === pathname);
    return <nav className={styles.bar} aria-label="Dashboard navigation" data-mobile-bottom-nav style={{ '--mobile-tab-position': position }}>
        <span className={styles.indicator} aria-hidden="true" data-tab-indicator hidden={position < 0} />
        {mobileTabs.map(({ to, label }) => {
            const Icon = icons[label];
            return <NavLink key={to} to={to} end className={styles.tab}>
                <span className={styles.icon}><Icon /></span>
                <span className={styles.label}>{label}</span>
            </NavLink>;
        })}
    </nav>;
}
