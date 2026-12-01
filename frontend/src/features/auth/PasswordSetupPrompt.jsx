import { useState } from 'react';
import { Link } from 'react-router';
import Modal from '../../components/Modal';
import styles from './PasswordSetupPrompt.module.css';

export default function PasswordSetupPrompt({ user }) {
    const [dismissed, setDismissed] = useState(false);
    const key = 'compose-password-reminder-' + user?.id;
    let alreadySeen = false;
    try { alreadySeen = sessionStorage.getItem(key) === 'dismissed'; } catch { /* This tab still works. */ }
    if (!user || user.hasPassword !== false || dismissed || alreadySeen) return null;
    function close() {
        try { sessionStorage.setItem(key, 'dismissed'); } catch { /* Remember for this render only. */ }
        setDismissed(true);
    }
    return <Modal title="Add a password to your account" onClose={close} focusField={false}>
        <div className={styles.content}>
            <svg className={styles.art} viewBox="0 0 80 80" fill="none" aria-hidden="true">
                <path d="M40 8 65 18v20c0 17-13 29-25 34C28 67 15 55 15 38V18L40 8Z" fill="var(--accent-hover)" stroke="currentColor" strokeWidth="2" />
                <rect x="27" y="34" width="26" height="22" rx="5" fill="var(--surface)" stroke="currentColor" strokeWidth="2" />
                <path d="M32 34v-6a8 8 0 0 1 16 0v6M40 43v5" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            </svg>
            <p>You signed in with Google before password setup was required. Add a password and review your account choices to finish setup.</p>
            <p className={styles.hint}>You can keep using Google sign-in. The reminder stays in your notifications until you add a password.</p>
            <div className={styles.actions}>
                <button type="button" onClick={close}>Later</button>
                <Link to="/complete-account" onClick={close}>Finish account setup →</Link>
            </div>
        </div>
    </Modal>;
}
