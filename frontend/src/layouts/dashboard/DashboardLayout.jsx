import { useState } from 'react';
import { Outlet, useLoaderData, Link  } from 'react-router';
import styles from './DashboardLayout.module.css'
import Sidebar from './Sidebar';
import Topbar from './Topbar';

import ComposeIcon from '../../components/icons/Compose';
import SidebarIcon from '../../components/icons/SidebarIcon';

export default function DashboardLayout() {
    const user = useLoaderData();
    const [showSidebar, setShowSidebar] = useState(() => window.matchMedia('(min-width: 761px)').matches);

    return (
        <div className={`${styles.layout} ${showSidebar ? '' : styles.collapsed}`}>
            <div className={styles.sidebarControls}>
                <Link to={"/dashboard"}>
                    <ComposeIcon />
                </Link>

                <button
                    type="button"
                    aria-label={ showSidebar ? 'Hide sidebar' : 'Show sidebar'}
                    aria-expanded={showSidebar}
                    onClick={() => setShowSidebar(previous => !previous)}
                >
                    <SidebarIcon />
                </button>
            </div>

            <Sidebar user={user} className={`${styles.sidebar} ${showSidebar ? styles.active : styles.disabled}`} />

            <main className={styles.main}>
                <Topbar></Topbar>
                
                <Outlet />
            </main>
        </div>
    );
}