import { useState } from 'react';
import { useLoaderData } from 'react-router';
import { signOut } from '../../features/notifications/browserPush';
import ComposeLogo from '../../brand/logo/react/ComposeLogo';
import { AdminButton, AdminIcon, AdminLink } from './AdminControls';
import styles from './SupportAdminPage.module.css';

export default function AdminSidebar() {
    const user = useLoaderData();
    const [leaving, setLeaving] = useState(false);
    const [error, setError] = useState('');
    async function leave() {
        if (leaving) return;
        setLeaving(true); setError('');
        try { await signOut(); }
        catch (err) { setError(err.message); setLeaving(false); }
    }
    return <aside className={styles.sidebar} aria-label="Administrator navigation">
        <div className={styles.brand}><AdminLink end to="/admin" aria-label="Compose administration"><ComposeLogo width={145}/></AdminLink><span><AdminIcon name="shield" size={13}/>Admin workspace</span></div>
        <nav aria-label="Administration">
            <AdminLink end to="/admin"><AdminIcon name="inbox"/><span>Feedback inbox</span></AdminLink>
            <AdminLink to="/admin/profile"><AdminIcon name="user"/><span>Admin profile</span></AdminLink>
        </nav>
        <div className={styles.adminIdentity}>
            <AdminLink to="/admin/profile" className={styles.account} aria-label="Your administrator profile"><span className={styles.accountAvatar} aria-hidden="true">{user.name.trim().split(/\s+/).slice(0,2).map(word => Array.from(word)[0]).join('')}</span><span><strong>{user.name}</strong><small>Administrator</small></span></AdminLink>
            <AdminButton className={styles.signOut} onClick={leave} disabled={leaving} aria-label={leaving ? 'Signing out' : 'Sign out'}><AdminIcon name="logout"/><span>{leaving ? 'Signing out…' : 'Sign out'}</span></AdminButton>
            {error && <p role="alert" className={styles.error}>{error}</p>}
        </div>
    </aside>;
}
