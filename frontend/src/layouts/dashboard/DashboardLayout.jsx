import { useState } from 'react';
import { Outlet, useLoaderData, Link  } from 'react-router';
import styles from './DashboardLayout.module.css'
import Sidebar from './Sidebar';
import Topbar from './Topbar';

export default function DashboardLayout() {
    const user = useLoaderData();
    const [showSidebar, setShowSidebar] = useState(true);

    return (
        <div className={`${styles.layout} ${showSidebar ? '' : styles.collapsed}`}>
            <div className={styles.sidebarControls}>
                <Link to={"/dashboard"}>
                    <svg
                        width="24"
                        height="24"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                    >
                        <rect x="3" y="3" width="18" height="18" rx="3.5" />
                        <path d="M9 3v18" />
                    </svg>
                </Link>

                <button
                    type="button"
                    aria-label={
                        showSidebar ? 'Hide sidebar' : 'Show sidebar'
                    }
                    aria-expanded={showSidebar}
                    onClick={() => setShowSidebar(previous => !previous)}
                >
                    <svg
                        width="24"
                        height="24"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                    >
                        <rect x="3" y="3" width="18" height="18" rx="3.5" />
                        <path d="M9 3v18" />
                    </svg>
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