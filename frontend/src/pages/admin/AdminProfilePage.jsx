import { useEffect, useState } from 'react';
import { useLoaderData } from 'react-router';
import { api } from '../../api';
import { GoogleLink } from '../../features/auth/GoogleAuth';
import AdminSidebar from './AdminSidebar';
import ProfileAvatar from '../../features/account/avatars/ProfileAvatar';
import desktop from './AdminProfile.module.css';
import styles from './SupportAdminPage.module.css';

export default function AdminProfilePage() {
    const user = useLoaderData();
    const [profile, setProfile] = useState(null);
    const [error, setError] = useState('');
    useEffect(() => {
        document.title = 'Administrator profile · Compose';
        const controller = new AbortController();
        api('/account', {signal:controller.signal}).then(data => {
            if (!controller.signal.aborted) setProfile(data.user);
        }).catch(err => { if (!controller.signal.aborted) setError(err.message); });
        return () => controller.abort();
    }, []);
    return <div className={styles.shell}><AdminSidebar /><main className={styles.main}>
        <header className={styles.header}><div><p>Administration / Profile</p><h1>Administrator profile</h1><p>Manage access to your internal workspace.</p></div></header>
        <div className={desktop.grid}><section className={styles.detail + ' ' + desktop.mobileDetails}><h2>{user.name}</h2><p>{user.email}</p><p>Role: Support administrator</p><p>Email: Verified</p></section><section className={styles.detail + ' ' + desktop.details}><h2>Profile details</h2><div className={desktop.identity}><ProfileAvatar name={user.name} avatar={user.avatar} className={desktop.avatar}/><div><h3>{user.name}</h3><p>{user.email}</p></div></div><div className={desktop.verified}><strong>Email verified</strong><p>This account has verified its email.</p></div><p>Role: Support administrator</p></section><div className={desktop.security}>
        {error && <p className={styles.error} role="alert">{error}</p>}
        {profile && <GoogleLink linked={profile.googleLinked} className={styles.profileCard}/>}
        <section className={styles.profileCard}><h2>Account security</h2><p>To change a forgotten password, sign out and use the password reset link. Enable two-step verification on your linked Google account.</p></section>
        </div></div>
    </main></div>;
}
