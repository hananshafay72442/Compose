import { NavLink } from 'react-router';
import { trackConversationScroll } from '../../features/rooms/conversationScroll';
import styles from './Sidebar.module.css';

import DashboardIcon from '../../components/icons/DashboardIcon.jsx';
import RoomsIcon from '../../components/icons/RoomsIcon.jsx'
import SettingsIcon from '../../components/icons/SettingsIcon.jsx';
import SupportGuide from '../../pages/support/SupportGuide';
import SupportIcon from '../../components/icons/SupportIcon.jsx';
import CalendarIcon from '../../components/icons/CalendarIcon.jsx';
import ProfileAvatar from '../../features/account/avatars/ProfileAvatar';

function supportRipple(event) {
    if (event.type === 'keydown' && (event.key !== 'Enter' || event.repeat)) return;
    if (event.type === 'pointerdown' && event.button !== 0) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const surface = event.currentTarget.querySelector('[data-support-button]');
    const bounds = surface.getBoundingClientRect();
    const keyboard = event.type === 'keydown';
    const x = keyboard ? bounds.width / 2 : Math.max(0, Math.min(bounds.width, event.clientX - bounds.left));
    const y = keyboard ? bounds.height / 2 : Math.max(0, Math.min(bounds.height, event.clientY - bounds.top));
    const radius = Math.hypot(Math.max(x, bounds.width - x), Math.max(y, bounds.height - y));
    const ripple = document.createElement('span');
    ripple.className = styles.supportRipple;
    ripple.setAttribute('aria-hidden', 'true');
    Object.assign(ripple.style, { left: `${x - radius}px`, top: `${y - radius}px`, width: `${radius * 2}px`, height: `${radius * 2}px` });
    ripple.addEventListener('animationend', () => ripple.remove(), { once: true });
    surface.append(ripple);
}

export default function Sidebar({ user, className = '', children, collapsed = false }) {
    const iconProps = label => collapsed ? { 'aria-label': label, title: label } : {};
    return (
        <aside id="dashboard-sidebar" className={`${styles.sidebar} ${className}`}
            ref={trackConversationScroll} data-collapsed={collapsed || undefined}>
            {children}
            <nav className={styles.navigation} aria-label="Dashboard navigation">
                <NavLink to="/dashboard" {...iconProps('Dashboard')} end className={styles.link}>
                    <DashboardIcon />
                    <span>Dashboard</span>
                </NavLink>

                <NavLink to="/dashboard/rooms" {...iconProps('Rooms')} className={styles.link}>
                    <RoomsIcon />
                    <span>Rooms</span>
                </NavLink>

                <NavLink to="/dashboard/deadlines" {...iconProps('Deadlines')} className={styles.link}>
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                        <rect x="3" y="5" width="18" height="16" rx="3" />
                        <path d="M7 3v4M17 3v4M3 10h18m-12 5 2.2 2.2L15.5 13" />
                    </svg>
                    <span>Deadlines</span>
                </NavLink>
                <NavLink to="/dashboard/calendar" {...iconProps('Calendar')} className={styles.link}>
                    <CalendarIcon /><span>Calendar</span>
                </NavLink>
                <NavLink to="/dashboard/university" {...iconProps('University')} className={styles.link}>
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m2 9 10-5 10 5-10 5L2 9Zm4 2v6c4 3 8 3 12 0v-6m4-2v8" /></svg>
                    <span>University</span>
                </NavLink>
            </nav>

            <nav className={styles.bottomNavigation} aria-label="Account navigation">
                <NavLink to="/dashboard/support" {...iconProps('Support')} className={styles.supportCard}
                    onPointerEnter={event => { if (event.pointerType !== 'touch') supportRipple(event); }} onPointerDown={supportRipple} onKeyDown={supportRipple}>
                    <SupportGuide className={styles.supportArt} />
                    <span data-support-button className={styles.supportButton}><SupportIcon /><span>Support</span><span aria-hidden="true">→</span></span>
                </NavLink>

                <div className={styles.accountLinks}>
                    <NavLink to="/dashboard/settings" {...iconProps('Settings')} className={styles.link}>
                        <SettingsIcon />
                        <span>Settings</span>
                    </NavLink>

                    <NavLink to="/dashboard/profile" {...iconProps(user.name || 'Profile')} className={styles.link}>
                        <ProfileAvatar avatar={user.avatar} name={user.name} />
                        <span>{user.name}</span>
                    </NavLink>
                </div>
            </nav>
        </aside>
    );
}
