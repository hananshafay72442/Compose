import { useState } from 'react';
import { Outlet, useLoaderData, Link, useMatch  } from 'react-router';
import styles from './DashboardLayout.module.css'
import Sidebar from './Sidebar';
import Topbar from './Topbar';

import ComposeIcon from '../../components/icons/Compose';
import SidebarIcon from '../../components/icons/SidebarIcon';

export default function DashboardLayout() {
    const user = useLoaderData();
    const [showSidebar, setShowSidebar] = useState(() => window.matchMedia('(min-width: 761px)').matches);

    const roomMatch = useMatch('/dashboard/rooms/:token');
    const focused = Boolean(roomMatch && !['new', 'join'].includes(roomMatch.params.token));
    const sidebarVisible = showSidebar && !focused;

    return (
        <div className={`${styles.layout} ${sidebarVisible ? '' : styles.collapsed} ${focused ? styles.focused : ''}`}>
            {!focused && <div className={styles.sidebarControls}>
                <Link to={"/dashboard"}>
                    <ComposeIcon />
                </Link>

                <button
                    type="button"
                    aria-label={ sidebarVisible ? 'Hide sidebar' : 'Show sidebar'}
                    aria-expanded={sidebarVisible}
                    onClick={() => setShowSidebar(previous => !previous)}
                >
                    <SidebarIcon />
                </button>
            </div>}

            <Sidebar user={user} className={`${styles.sidebar} ${sidebarVisible ? styles.active : styles.disabled}`} />

            <main className={styles.main}>
                {!focused && <Topbar />}
                
                <Outlet />
            </main>
        </div>
    );
}