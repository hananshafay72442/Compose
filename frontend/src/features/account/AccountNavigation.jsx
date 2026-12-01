import { NavLink } from 'react-router';
import styles from './Account.module.css';

export default function AccountNavigation() {
    return <nav className={styles.accountNavigation} aria-label="Profile and settings">
        <NavLink to="/dashboard/profile">Profile</NavLink>
        <NavLink to="/dashboard/settings">Settings</NavLink>
        <NavLink to="/dashboard/support">Support</NavLink>
        <NavLink to="/feedback">Feedback</NavLink>
        <NavLink to="/privacy">Privacy</NavLink>
    </nav>;
}
