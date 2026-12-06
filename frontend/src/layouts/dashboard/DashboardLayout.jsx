import { useState, useSyncExternalStore } from 'react';
import { Link, Outlet, useLoaderData, useLocation, useMatch } from 'react-router';
import styles from './DashboardLayout.module.css';
import Sidebar from './Sidebar';
import MobileBottomNav from './MobileBottomNav';
import Topbar from './Topbar';
import Onboarding from '../../features/onboarding/Onboarding';
import MobileTabPager from './MobileTabPager';
import { mobileTabs } from './mobileTabs';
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
    const inbox = useMatch('/dashboard/notifications');
    const focused = Boolean(inbox || (roomMatch && !['new', 'join'].includes(roomMatch.params.token)));
    const sidebarExpanded = desktopExpanded && !mobile && !focused;
    const { pathname } = useLocation();
    const tabPager = mobile && mobileTabs.some(tab => tab.to === pathname);

    return (
        <div className={`${styles.layout} ${focused ? styles.focused : ''} ${dashboardHome ? styles.dashboardViewport : ''} ${tabPager ? styles.tabViewport : ''}`}
            data-sidebar-expanded={sidebarExpanded}>
            {!focused && (mobile ? <MobileHeader /> : <>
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

            {!focused && !mobile && !dashboardHome && <div className={styles.notifications}><NotificationBell /></div>}
            <a href="#dashboard-main" className={styles.skipLink}>Skip to content</a>
            <main id="dashboard-main" tabIndex={-1} className={`${styles.main} ${dashboardHome ? styles.dashboardHome : ''}`}>
                {!focused && !dashboardHome && <Topbar />}
                {tabPager ? <MobileTabPager /> : <Outlet />}
            </main>
            {!focused && mobile && <MobileBottomNav />}
            <Onboarding key={pathname} />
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

function MobileHeader() {
    return <header className={styles.mobileHeader}>
        <Link className={styles.mobileBrand} to="/dashboard" aria-label="Compose dashboard">
            <ComposeLogo palette="theme" width={140} label="" />
        </Link>
        <div className={styles.mobileActions}>
            <NotificationBell />
            <Link className={styles.mobileNew} to="/dashboard/rooms/new" aria-label="Create room">
                <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="4" /><path d="M12 7v10M7 12h10" /></svg>
                <span>New</span>
            </Link>
            <Link className={styles.mobileJoin} to="/dashboard/rooms/join" aria-label="Join room">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v16h-6M3 12h12m-5-5 5 5-5 5" /></svg>
                <span>Join</span>
            </Link>
        </div>
    </header>;
}
