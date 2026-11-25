import { useState, useSyncExternalStore } from 'react';
import { Link, Outlet, useLoaderData, useMatch } from 'react-router';
import styles from './DashboardLayout.module.css';
import Sidebar from './Sidebar';
import MobileBottomNav from './MobileBottomNav';
import Topbar from './Topbar';
import { AccountProvider, useAccount } from '../../features/account/AccountContext';
import { NotificationProvider } from '../../features/notifications/NotificationProvider';
import NotificationBell from '../../features/notifications/NotificationBell';

import ComposeIcon from '../../components/icons/Compose';
import ComposeLogo from '../../brand/logo/react/ComposeLogo';
import SidebarIcon from '../../components/icons/SidebarIcon';

const mobileSidebarQuery = '(max-width: 760px)';

function subscribeToSidebarWidth(onChange) {
    const media = window.matchMedia(mobileSidebarQuery);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
}

function isMobileSidebar() {
    return window.matchMedia(mobileSidebarQuery).matches;
}

export default function DashboardLayout() {
    const user = useLoaderData();
    return <AccountProvider initialUser={user}><NotificationProvider><DashboardShell /></NotificationProvider></AccountProvider>;
}

function DashboardShell() {
    const { user } = useAccount();
    const mobile = useSyncExternalStore(subscribeToSidebarWidth, isMobileSidebar);
    const [desktopExpanded, setDesktopExpanded] = useState(true);

    const roomMatch = useMatch('/dashboard/rooms/:token');
    const dashboardHome = Boolean(useMatch({ path: '/dashboard', end: true }));
    const focused = Boolean(roomMatch && !['new', 'join'].includes(roomMatch.params.token));
    const sidebarExpanded = desktopExpanded && !mobile && !focused;

    return (
        <div className={`${styles.layout} ${focused ? styles.focused : ''} ${dashboardHome ? styles.dashboardViewport : ''}`}
            data-sidebar-expanded={sidebarExpanded}>
            {!focused && (mobile ? <Link className={styles.mobileBrand} to="/dashboard" aria-label="Compose dashboard"><ComposeLogo palette="theme" width={140} label="" /></Link> : <>
                <div className={styles.sidebarControls}>
                    <DashboardBrand />
                    <button className={styles.control} type="button" aria-controls="dashboard-sidebar"
                        aria-label={sidebarExpanded ? 'Hide sidebar' : 'Show sidebar'} aria-expanded={sidebarExpanded}
                        onClick={() => setDesktopExpanded(expanded => !expanded)}>
                        <SidebarIcon />
                    </button>
                </div>
                <div className={styles.sidebarSlot} id="dashboard-sidebar" inert={!sidebarExpanded} aria-hidden={!sidebarExpanded}>
                    <Sidebar user={user} className={styles.desktopSidebar} />
                </div>
            </>)}

            {!focused && (mobile || !dashboardHome) && <div className={styles.notifications}><NotificationBell /></div>}
            <main className={`${styles.main} ${dashboardHome ? styles.dashboardHome : ''}`}>
                {!focused && !dashboardHome && <Topbar />}
                <Outlet />
            </main>
            {!focused && mobile && <MobileBottomNav />}
        </div>
    );
}

function DashboardBrand() {
    return (
        <Link className={styles.control} to="/dashboard" aria-label="Compose dashboard">
            <ComposeIcon />
        </Link>
    );
}
