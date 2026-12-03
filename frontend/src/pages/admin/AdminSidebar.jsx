import { useState } from 'react';
import { NavLink, useLoaderData } from 'react-router';
import { signOut } from '../../features/notifications/browserPush';
import styles from './SupportAdminPage.module.css';

export default function AdminSidebar() {
    const user = useLoaderData();
    const [leaving, setLeaving] = useState(false);
    const [error, setError] = useState('');
    async function leave() {
        setLeaving(true); setError('');
        try { await signOut(); }
        catch (err) { setError(err.message); setLeaving(false); }
    }
    return <aside className={styles.sidebar}>
        <strong>Compose <span>Admin</span></strong>
        <nav aria-label="Administration"><NavLink end to="/admin">Support inbox</NavLink><NavLink to="/admin/profile">Admin profile</NavLink></nav>
        <div className={styles.adminIdentity}><strong>{user.name}</strong><small>Administrator</small><button type="button" onClick={leave} disabled={leaving}>{leaving ? 'Signing out…' : 'Sign out'}</button>{error && <p role="alert">{error}</p>}</div>
    </aside>;
}
