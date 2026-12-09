import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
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
import ProfileAvatar from '../../features/account/avatars/ProfileAvatar';
import { GlobalSearchProvider, GlobalSearchButton } from '../../features/search/GlobalSearch';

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
    return <AccountProvider initialUser={user}><NotificationProvider><GlobalSearchProvider><DashboardShell /></GlobalSearchProvider></NotificationProvider></AccountProvider>;
}

function DashboardShell() {
    const { user } = useAccount();
    const mobile = useSyncExternalStore(subscribeToSidebarWidth, isMobileSidebar);
    const [desktopExpanded, setDesktopExpanded] = useState(true);

    const roomMatch = useMatch('/dashboard/rooms/:token');
    const dashboardHome = Boolean(useMatch({ path: '/dashboard', end: true }));
    const inbox = useMatch('/dashboard/notifications');
    const roomOpen = Boolean(roomMatch && !['new', 'join'].includes(roomMatch.params.token));
    const focused = Boolean(inbox || roomOpen);
    const sidebarExpanded = desktopExpanded && !mobile && !focused;
    const { pathname } = useLocation();
    const tabPager = mobile && mobileTabs.some(tab => tab.to === pathname);
    const main = useRef(null);
    useEffect(() => {
        if (mobile) main.current?.scrollTo(0, 0);
    }, [pathname, mobile]);

    return (
        <div className={`${styles.layout} ${focused ? styles.focused : ''} ${dashboardHome ? styles.dashboardViewport : ''}`}
            data-sidebar-expanded={sidebarExpanded} data-mobile-room={mobile && roomOpen ? '' : undefined}>
            {!focused && (mobile ? <MobileHeader /> : <>
                <div className={styles.sidebarControls}>
                    <DashboardBrand />
                    <GlobalSearchButton showShortcut />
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
            <main id="dashboard-main" tabIndex={-1} ref={main} className={`${styles.main} ${dashboardHome ? styles.dashboardHome : ''}`}>
                {!focused && !mobile && !dashboardHome && <Topbar />}
                {tabPager ? <MobileTabPager /> : mobile && !focused
                    ? <div className={styles.mobilePage}><Outlet /></div> : <Outlet />}
            </main>
            {mobile && !inbox && <MobileBottomNav />}
            <Onboarding key={pathname} mobile={mobile} />
        </div>
    );
}

function DashboardBrand() {
    return (
        <Link className={styles.control} to="/" aria-label="Compose home">
            <ComposeIcon />
        </Link>
    );
}

function MobileHeader() {
    const { user } = useAccount();
    return <header className={styles.mobileHeader}>
        <Link className={styles.mobileBrand} to="/dashboard" aria-label="Compose dashboard">
            <ComposeLogo palette="theme" width={116} label="" />
        </Link>
        <div className={styles.mobileActions}>
            <GlobalSearchButton />
            <NotificationBell />
            <Link className={styles.mobileProfile} to="/dashboard/profile" aria-label="Profile and settings">
                <ProfileAvatar name={user?.name || ''} avatar={user?.avatar} className={styles.mobileProfileAvatar} />
            </Link>
        </div>
    </header>;
}
