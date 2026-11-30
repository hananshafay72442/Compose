import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { api } from '../../api';
import styles from './GoogleAuth.module.css';

const messages = {
    unavailable: 'Google sign-in is temporarily unavailable.',
    expired: 'This Google sign-in request expired. Please try again.',
    cancelled: 'Google sign-in was cancelled.',
    failed: 'Google sign-in failed. Please try again.',
    unverified: 'Use a verified Gmail or Google Workspace address, or sign up with a password.',
    existing: 'This email already has a Compose account. Sign in with your password, then link Google from Your profile.',
    different: 'Choose the verified Google account with the email shown on your profile.',
    already_linked: 'This Google account could not be linked because an account is already linked.',
    linked: 'Google account linked.',
};

function useGoogleEnabled() {
    const [enabled, setEnabled] = useState(false);
    useEffect(() => {
        const controller = new AbortController();
        api('/auth/google/status', { signal: controller.signal })
            .then(data => setEnabled(data.enabled === true))
            .catch(() => {});
        return () => controller.abort();
    }, []);
    return enabled;
}

function GoogleIcon() {
    return (
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 48 48">
            <path fill="#4285F4" d="M43.61 24.46c0-1.36-.12-2.66-.35-3.92H24v7.42h11.01a9.41 9.41 0 0 1-4.08 6.17v5.13h6.62c3.86-3.56 6.06-8.79 6.06-14.8Z" />
            <path fill="#34A853" d="M24 44c5.51 0 10.13-1.83 13.51-4.96l-6.62-5.13c-1.83 1.23-4.17 1.96-6.89 1.96-5.33 0-9.86-3.6-11.47-8.44H5.7v5.31A20 20 0 0 0 24 44Z" />
            <path fill="#FBBC05" d="M12.53 27.43a12.02 12.02 0 0 1 0-6.86v-5.31H5.7A20 20 0 0 0 4 24c0 3.15.74 6.14 2.05 8.79l6.48-5.36Z" />
            <path fill="#EA4335" d="M24 12.13c3 0 5.69 1.03 7.8 3.05l5.85-5.85C34.11 6.03 29.51 4 24 4A20 20 0 0 0 5.7 15.26l6.83 5.31c1.61-4.84 6.14-8.44 11.47-8.44Z" />
        </svg>
    );
}

export function GoogleSignIn() {
    const enabled = useGoogleEnabled();
    const [query] = useSearchParams();
    const code = query.get('google');
    const next = query.get('next');
    const href = '/api/auth/google/start' + (next ? '?' + new URLSearchParams({ next }) : '');
    const message = Object.hasOwn(messages, code) ? messages[code] : '';

    if (!enabled && !message) return null;
    return (
        <div className={styles.signIn}>
            {enabled && <><div className={styles.divider}><span>or</span></div>
                <a className={styles.button} href={href}><GoogleIcon />Continue with Google</a></>}
            {message && <p className={styles.error} role="alert">{message}</p>}
        </div>
    );
}

export function GoogleLink({ linked, className }) {
    const enabled = useGoogleEnabled();
    const [query] = useSearchParams();
    const code = query.get('google');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const message = error || (Object.hasOwn(messages, code) ? messages[code] : '');

    async function connect() {
        setError('');
        setBusy(true);
        try {
            const { url } = await api('/auth/google/link', { method: 'POST' });
            window.location.assign(url);
        } catch (err) {
            setError(err.message);
            setBusy(false);
        }
    }

    if (!enabled && !linked && !message) return null;
    return (
        <div className={className}>
            <h2>Google sign-in</h2>
            <div className={styles.link}>
            {linked ? <p role="status">Google account linked.</p> : enabled && (
                <button className={styles.button} type="button" disabled={busy} onClick={connect}>
                    <GoogleIcon />{busy ? 'Opening Google…' : 'Link Google account'}
                </button>
            )}
                {message && code !== 'linked' && <p className={styles.error} role="alert">{message}</p>}
            </div>
        </div>
    );
}
