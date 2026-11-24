import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Link, Outlet, useLoaderData, useLocation, useMatch } from 'react-router';
import styles from './DashboardLayout.module.css';
import Sidebar from './Sidebar';
import Topbar from './Topbar';
import { AccountProvider, useAccount } from '../../features/account/AccountContext';
import { NotificationProvider } from '../../features/notifications/NotificationProvider';
import NotificationBell from '../../features/notifications/NotificationBell';

import ComposeIcon from '../../components/icons/Compose';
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
            {!focused && (mobile ? <MobileSidebar user={user} /> : <>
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

            {!focused && !dashboardHome && <div className={styles.notifications}><NotificationBell /></div>}
            <main className={`${styles.main} ${dashboardHome ? styles.dashboardHome : ''}`}>
                {!focused && !dashboardHome && <Topbar />}
                <Outlet />
            </main>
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

function MobileSidebar({ user }) {
    const dialog = useRef(null);
    const opener = useRef(null);
    const closeButton = useRef(null);
    const [open, setOpen] = useState(false);
    const { key } = useLocation();

    useEffect(() => { dialog.current?.close(); }, [key]);

    function openDrawer() {
        dialog.current.showModal();
        closeButton.current.focus({ preventScroll: true });
        setOpen(true);
    }

    function closeDrawer(event) {
        const backdrop = event.target === event.currentTarget;
        const followsLink = event.target.closest('a[href]') && !event.defaultPrevented &&
            !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
        if (backdrop || followsLink) dialog.current.close();
    }

    function finishClosing(event) {
        if (event.currentTarget.open) return;
        setOpen(false);
        opener.current?.focus({ preventScroll: true });
    }

    return <>
        <div className={`${styles.sidebarControls} ${styles.mobileControls}`}>
            <DashboardBrand />
            <button ref={opener} className={styles.control} type="button" aria-label="Open sidebar"
                aria-controls="dashboard-sidebar" aria-haspopup="dialog" aria-expanded={open} onClick={openDrawer}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                    strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                    <path d="M4 7h16M4 12h16M4 17h11" />
                </svg>
            </button>
        </div>
        <dialog className={styles.drawer} id="dashboard-sidebar" aria-label="Dashboard menu" ref={dialog}
            onClickCapture={closeDrawer} onClose={finishClosing}>
            <Sidebar user={user} className={styles.mobileSidebar}>
                <div className={styles.drawerHeading}>
                    <DashboardBrand />
                    <button ref={closeButton} className={styles.control} type="button" aria-label="Close sidebar"
                        onClick={() => dialog.current.close()}>
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                            strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                            <path d="m6 6 12 12M18 6 6 18" />
                        </svg>
                    </button>
                </div>
            </Sidebar>
        </dialog>
    </>;
}

