import { useState } from 'react';
import { GoogleLink } from '../../features/auth/GoogleAuth';
import { useAccount } from '../../features/account/AccountContext';
import { signOut } from '../../features/notifications/browserPush';
import Skeleton from '../../components/Skeleton';
import styles from '../../features/account/Account.module.css';

export default function ProfilePage() {
    const account = useAccount();
    return <section className={styles.page}><header className={styles.heading}><h1>Your profile</h1><p>The name your teammates see across Compose.</p></header>
        {account.error && <p className={styles.error} role="alert">{account.error} <button type="button" onClick={account.retry}>Retry</button></p>}
        {!account.settings ? !account.error && <Skeleton kind="workspace" /> : <ProfileForm user={account.user} saveProfile={account.saveProfile} />}
    </section>;
}
function ProfileForm({ user, saveProfile }) {
    const [name,setName] = useState(user.name);
    const [bio,setBio] = useState(user.bio || '');
    const [busy,setBusy] = useState(false), [status,setStatus] = useState(''), [error,setError] = useState('');
    const [leaving,setLeaving] = useState(false);
    async function save(event) {
        event.preventDefault(); setBusy(true); setStatus(''); setError('');
        try { await saveProfile({name:name.trim(),bio:bio.trim()}); setStatus('Profile saved.'); }
        catch(err) { setError(err.message); } finally { setBusy(false); }
    }
    async function leave() {
        setLeaving(true); setError('');
        try { await signOut(); } catch(err) { setError(err.message); setLeaving(false); }
    }
    return <><div className={styles.profileHead}><div className={styles.avatar} aria-hidden="true">{user.name.trim().split(/\s+/).map(word => word[0]).slice(0,2).join('').toUpperCase()}</div><div><h2>{user.name}</h2><p>{user.roomCount} {user.roomCount === 1 ? 'room' : 'rooms'} · {user.email}</p></div></div>
        <form className={styles.card} onSubmit={save}><label className={styles.field}>Full name<input value={name} onChange={event => setName(event.target.value)} maxLength={100} required autoComplete="name" disabled={busy} /></label>
            <label className={styles.field}>Bio<textarea value={bio} onChange={event => setBio(event.target.value)} maxLength={240} rows={3} placeholder="A little about you (optional)" disabled={busy} /><small className={styles.hint}>{bio.length}/240</small></label>
            <label className={styles.field}>Email address<input value={user.email} readOnly type="email" /><small className={styles.hint}>Your sign-in email.</small></label>
            {error && <p className={styles.error} role="alert">{error}</p>}
            <div className={styles.actions}><button className={styles.primary} type="submit" disabled={busy || !name.trim()}>{busy ? 'Saving…' : 'Save profile'}</button>{status && <p className={styles.status} role="status">{status}</p>}</div>
        </form>
        <GoogleLink linked={user.googleLinked} className={styles.card} />
        <div className={styles.card}><h2>Your session</h2><p className={styles.hint}>Sign out of Compose on this device.</p><button type="button" className={styles.quiet} onClick={leave} disabled={leaving}>{leaving ? 'Signing out…' : 'Sign out'}</button></div>
    </>;
}
