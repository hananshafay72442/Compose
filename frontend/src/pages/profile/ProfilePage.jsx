import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { api } from '../../api';
import { GoogleLink } from '../../features/auth/GoogleAuth';
import { useAccount } from '../../features/account/AccountContext';
import { signOut } from '../../features/notifications/browserPush';
import Modal from '../../components/Modal';
import Skeleton from '../../components/Skeleton';
import styles from '../../features/account/Account.module.css';
import AccountNavigation from '../../features/account/AccountNavigation';
import ProfileAvatar from '../../features/account/avatars/ProfileAvatar';
import { avatarOptions } from '../../features/account/avatars/avatarOptions';
import avatarStyles from '../../features/account/avatars/ProfileAvatar.module.css';

export default function ProfilePage() {
    const account = useAccount();
    const location = useLocation();
    return <section className={styles.page}><header className={styles.heading}><h1>Your profile</h1><p>The name your teammates see across Compose.</p></header>
        <AccountNavigation />
        {typeof location.state?.message === 'string' && <p className={styles.status} role="status">{location.state.message}</p>}
        {account.error && <p className={styles.error} role="alert">{account.error} <button type="button" onClick={account.retry}>Retry</button></p>}
        {!account.settings ? !account.error && <Skeleton kind="workspace" /> : <ProfileForm user={account.user} saveProfile={account.saveProfile} reload={account.retry} />}
    </section>;
}
function ProfileForm({ user, saveProfile, reload }) {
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
    return <><div className={styles.profileHead}><ProfileAvatar avatar={avatar} name={name} className={styles.avatar} /><div><h2>{user.name}</h2><p>{user.roomCount} {user.roomCount === 1 ? 'room' : 'rooms'} · {user.email}</p></div></div>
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
        </form>
        <GoogleLink linked={user.googleLinked} className={styles.card} />
        <GitHubLink user={user} reload={reload} />
        {user.hasPassword ? <PasswordForm /> : <section className={styles.card}><h2>Add your password</h2>
            <p className={styles.hint}>Finish setting up your account with a password. Google sign-in stays available.</p>
            <Link className={styles.primary} to="/complete-account">Finish account setup</Link></section>}
        <div className={styles.card}><h2>Your session</h2><p className={styles.hint}>Sign out of Compose on this device.</p><button type="button" className={styles.quiet} onClick={leave} disabled={leaving}>{leaving ? 'Signing out…' : 'Sign out'}</button></div>
        <DeleteAccount user={user} />
    </>;
}

function PasswordForm() {
    const [busy, setBusy] = useState(false);
    const [state, setState] = useState(null);
    async function submit(event) {
        event.preventDefault();
        const form = event.currentTarget;
        const body = Object.fromEntries(new FormData(form));
        setBusy(true);
        setState(null);
        try {
            await api('/account/password', { method: 'PUT', body });
            form.reset();
            setState({ message: 'Password changed. Your other sessions have been signed out.' });
        } catch (err) { setState({ error: err.message }); }
        finally { setBusy(false); }
    }
    return <form className={styles.card} onSubmit={submit}>
        <h2>Change password</h2>
        <label className={styles.field}>Current password<input name="currentPassword" type="password" autoComplete="current-password" maxLength={128} required disabled={busy} /></label>
        <label className={styles.field}>New password<input name="newPassword" type="password" autoComplete="new-password" minLength={15} maxLength={128} required disabled={busy} /></label>
        <label className={styles.field}>Confirm new password<input name="confirmPassword" type="password" autoComplete="new-password" minLength={15} maxLength={128} required disabled={busy} /></label>
        {state?.error && <p role="alert" className={styles.error}>{state.error}</p>}
        {state?.message && <p role="status">{state.message}</p>}
        <button className={styles.primary} disabled={busy} type="submit">{busy ? 'Saving…' : 'Change password'}</button>
    </form>;
}

const githubResults = {
    linked: 'GitHub account verified.', expired: 'The linking request expired. Start again from this page.',
    failed: 'GitHub could not verify the account.', conflict: 'This GitHub identity could not be linked to your profile.',
};

function GitHubLink({ user, reload }) {
    const [params] = useSearchParams();
    const [enabled, setEnabled] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    useEffect(() => {
        const controller = new AbortController();
        api('/auth/github/status', { signal: controller.signal }).then(data => {
            if (!controller.signal.aborted) setEnabled(data.enabled);
        }).catch(err => { if (!controller.signal.aborted) setError(err.message); });
        return () => controller.abort();
    }, []);
    async function change() {
        setBusy(true); setError('');
        try {
            if (user.githubLogin) {
                await api('/auth/github/link', { method: 'DELETE' });
                reload();
            } else {
                const data = await api('/auth/github/link', { method: 'POST' });
                window.location.assign(data.url);
            }
        } catch (err) { setError(err.message); }
        finally { setBusy(false); }
    }
    return <section className={styles.card}>
        <h2>GitHub identity</h2>
        {user.githubLogin && <p>Verified as @{user.githubLogin}</p>}
        {githubResults[params.get('github')] && <p role="status">{githubResults[params.get('github')]}</p>}
        {enabled === false && !user.githubLogin && <p className={styles.hint}>GitHub linking is currently unavailable.</p>}
        {error && <p className={styles.error} role="alert">{error}</p>}
        {(enabled || user.githubLogin) && <button className={styles.quiet} type="button" disabled={busy}
            onClick={change}>{user.githubLogin ? 'Disconnect GitHub' : 'Connect GitHub'}</button>}
    </section>;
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
