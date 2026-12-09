import { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { api } from '../../api';
import { GoogleLink } from '../../features/auth/GoogleAuth';
import { useAccount } from '../../features/account/AccountContext';
import { signOut } from '../../features/notifications/browserPush';
import Modal from '../../components/Modal';
import { ProfileLoading } from '../../features/account/AccountLoading';
import styles from '../../features/account/Account.module.css';
import desktop from '../settings/DesktopAccount.module.css';
import AccountNavigation from '../../features/account/AccountNavigation';
import ProfileAvatar from '../../features/account/avatars/ProfileAvatar';
import { avatarOptions } from '../../features/account/avatars/avatarOptions';
import avatarStyles from '../../features/account/avatars/ProfileAvatar.module.css';

export default function ProfilePage() {
    const account = useAccount();
    const location = useLocation();
    return <section className={styles.page + ' ' + desktop.page}><header className={styles.heading}><h1>Your profile</h1><p>The name your teammates see across Compose.</p></header>
        <AccountNavigation />
        {typeof location.state?.message === 'string' && <p className={styles.status} role="status">{location.state.message}</p>}
        {account.error && <p className={styles.error} role="alert">{account.error} <button type="button" onClick={account.retry}>Retry</button></p>}
        {!account.settings ? !account.error && <ProfileLoading /> : <ProfileForm user={account.user} saveProfile={account.saveProfile} />}
    </section>;
}
function ProfileForm({ user, saveProfile }) {
    const [name,setName] = useState(user.name);
    const [avatar, setAvatar] = useState(user.avatar || null);
    const [bio,setBio] = useState(user.bio || '');
    const [busy,setBusy] = useState(false), [status,setStatus] = useState(''), [error,setError] = useState('');
    const [leaving,setLeaving] = useState(false);
    async function save(event) {
        event.preventDefault(); setBusy(true); setStatus(''); setError('');
        try { await saveProfile({name:name.trim(),bio:bio.trim(),avatar}); setStatus('Profile saved.'); }
        catch(err) { setError(err.message); } finally { setBusy(false); }
    }
    async function leave() {
        setLeaving(true); setError('');
        try { await signOut(); } catch(err) { setError(err.message); setLeaving(false); }
    }
    return <div className={desktop.profileGrid}><div className={desktop.profileMain}><h2 className={desktop.desktopDetails}>Personal details</h2><div className={styles.profileHead}><ProfileAvatar avatar={avatar} name={name} className={styles.avatar} /><div><h2>{user.name}</h2><p>{user.roomCount} {user.roomCount === 1 ? 'room' : 'rooms'}<span className={desktop.profileEmail}>{user.email}</span></p></div></div>
        <form className={styles.card} onSubmit={save}>
            <fieldset className={avatarStyles.choices} disabled={busy}><legend>Choose your avatar</legend>
                {[{ id: null, label: 'Use initials' }, ...avatarOptions].map(option => <label key={option.id || 'initials'} title={option.label}>
                    <input type="radio" name="avatar" aria-label={option.label} checked={avatar === option.id}
                        onChange={() => setAvatar(option.id)} />
                    <ProfileAvatar avatar={option.id} name={name} />
                </label>)}
            </fieldset>
            <label className={styles.field}>Full name<input value={name} onChange={event => setName(event.target.value)} maxLength={100} required autoComplete="name" disabled={busy} /></label>
            <label className={styles.field}>Bio<textarea value={bio} onChange={event => setBio(event.target.value)} maxLength={240} rows={3} placeholder="A little about you (optional)" disabled={busy} /><small className={styles.hint}>{bio.length}/240</small></label>
            <label className={styles.field}>Email address<input value={user.email} readOnly type="email" /><small className={styles.hint}>Your sign-in email.</small></label>
            {error && <p className={styles.error} role="alert">{error}</p>}
            <div className={styles.actions}><button className={styles.primary} type="submit" disabled={busy || !name.trim()}>{busy ? 'Saving…' : 'Save profile'}</button>{status && <p className={styles.status} role="status">{status}</p>}</div>
        </form></div><div className={desktop.profileSide}>
        <GoogleLink linked={user.googleLinked} className={styles.card} />
        <GitHubProfileLink user={user} />
        <div className={styles.card}><h2>Your session</h2><p className={styles.hint}>Sign out of Compose on this device.</p><button type="button" className={styles.quiet} onClick={leave} disabled={leaving}>{leaving ? 'Signing out…' : 'Sign out'}</button></div>
        <DeleteAccount user={user} />
    </div></div>;
}

const githubResults = {
    linked: 'GitHub account verified.', expired: 'The linking request expired. Start again from this page.',
    failed: 'GitHub could not verify the account.', conflict: 'This GitHub identity could not be linked to your profile.',
};

function GitHubProfileLink({user}) {
    const [params]=useSearchParams();
    return <section className={styles.card}><h2>GitHub identity</h2>
        <p className={styles.hint}>{user.githubLogin?'Verified as @'+user.githubLogin:'Link your GitHub account for verified room contributions.'}</p>
        {githubResults[params.get('github')]&&<p role="status">{githubResults[params.get('github')]}</p>}
        <Link className={styles.quiet} to="/dashboard/settings#github-integration">Manage GitHub in Settings</Link>
    </section>;
}

function DeleteAccount({ user }) {
    const [open, setOpen] = useState(false);

    return (
        <section className={`${styles.card} ${styles.dangerZone}`}>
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
