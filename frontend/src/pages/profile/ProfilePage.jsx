import { useState } from 'react';
import { useNavigate } from 'react-router';
import { api } from '../../api';
import { GoogleLink } from '../../features/auth/GoogleAuth';
import { useAccount } from '../../features/account/AccountContext';
import { signOut } from '../../features/notifications/browserPush';
import Modal from '../../components/Modal';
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
        <DeleteAccount user={user} />
    </>;
}

function DeleteAccount({ user }) {
    const [open, setOpen] = useState(false);

    return (
        <section className={styles.card}>
            <div>
                <h2>Delete account</h2>
                <p className={styles.hint}>Permanently remove your Compose account.</p>
            </div>
            <button type="button" className={styles.dangerOutline} onClick={() => setOpen(true)}>
                Delete account
            </button>
            {open && <DeleteAccountDialog user={user} onClose={() => setOpen(false)} />}
        </section>
    );
}

function DeleteAccountDialog({ user, onClose }) {
    const navigate = useNavigate();
    const [confirmation, setConfirmation] = useState('');
    const [needsSignIn, setNeedsSignIn] = useState(!user.recentlyAuthenticated);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    async function submit(event) {
        event.preventDefault();
        if (busy || needsSignIn || confirmation !== 'DELETE') return;
        setBusy(true);
        setError('');
        try {
            await api('/account', { method: 'DELETE', body: { confirmation } });
            navigate('/login', { replace: true, state: { message: 'Your account was deleted.' } });
        } catch (err) {
            if (err.status === 403) setNeedsSignIn(true);
            else setError(err.message || 'Could not delete your account.');
            setBusy(false);
        }
    }

    async function signInAgain() {
        setBusy(true);
        setError('');
        try {
            await signOut('/login?next=/dashboard/profile');
        } catch (err) {
            setError(err.message || 'Could not sign out.');
            setBusy(false);
        }
    }

    return (
        <Modal title="Delete your account?" onClose={onClose} busy={busy}>
            <form className={styles.deleteForm} onSubmit={submit}>
                <p>Your profile, sign-in details, preferences, and room memberships for <strong>{user.email}</strong> will be permanently deleted.</p>
                <p>Shared room content will stay under “Deleted account.” Rooms you own pass to another member if one is available. Rooms you own alone will close to new joins.</p>
                {needsSignIn ? (
                    <p>Sign in again, then return here to confirm deletion.</p>
                ) : (
                    <label className={styles.field}>
                        Type DELETE to confirm
                        <input value={confirmation} onChange={event => setConfirmation(event.target.value)}
                            autoComplete="off" autoCapitalize="none" spellCheck={false} disabled={busy} />
                    </label>
                )}
                {error && <p className={styles.error} role="alert">{error}</p>}
                <div className={styles.actions}>
                    <button type="button" className={styles.quiet} onClick={onClose} disabled={busy}>Cancel</button>
                    {needsSignIn ? (
                        <button type="button" className={styles.primary} onClick={signInAgain} disabled={busy}>
                            {busy ? 'Signing out…' : 'Sign in again'}
                        </button>
                    ) : (
                        <button type="submit" className={styles.danger} disabled={busy || confirmation !== 'DELETE'}>
                            {busy ? 'Deleting…' : 'Permanently delete account'}
                        </button>
                    )}
                </div>
            </form>
        </Modal>
    );
}
