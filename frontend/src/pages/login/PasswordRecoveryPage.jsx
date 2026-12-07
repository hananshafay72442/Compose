import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router';
import ComposeLogo from '../../brand/logo/react/ComposeLogo';
import AuthCompanion from '../../features/auth/AuthCompanion';
import { useTurnstile } from '../../features/auth/Turnstile';
import { requestPasswordReset, resetPassword } from '../../features/auth/authApi';
import styles from '../../features/auth/AuthPage.module.css';
import formStyles from '../../features/auth/AuthForm.module.css';

export default function PasswordRecoveryPage() {
    const location = useLocation();
    const resetting = location.pathname === '/reset-password';
    const challenge = useTurnstile(resetting ? null : 'forgot_password');
    const [token] = useState(() => new URLSearchParams(location.hash.slice(1)).get('token') || '');
    const [show, setShow] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const [complete, setComplete] = useState(false);
    const validToken = /^[A-Za-z0-9_-]{43}$/.test(token);
    useEffect(() => {
        const previous = document.title;
        document.title = `${resetting ? 'Reset password' : 'Forgot password'} · Compose`;
        // Keep the bearer token out of visible browser history after reading it.
        if (resetting && window.location.hash) window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
        return () => { document.title = previous; };
    }, [resetting]);
    async function submit(event) {
        event.preventDefault(); if (busy || (!resetting && !challenge.ready)) return;
        const fields = new FormData(event.currentTarget);
        setBusy(true); setError(''); setMessage('');
        try {
            const result = resetting
                ? await resetPassword({ token, password: fields.get('password'), confirm_password: fields.get('confirm_password') })
                : await requestPasswordReset(fields.get('email').trim(), challenge.token);
            setMessage(result.message); setComplete(resetting);
        } catch (err) { setError(err.message); }
        finally { setBusy(false); if (!resetting) challenge.reset(); }
    }
    function checkPasswords(event) {
        const form = event.currentTarget.form;
        form.elements.confirm_password.setCustomValidity(form.elements.password.value !== form.elements.confirm_password.value ? 'Passwords must match.' : '');
    }
    return <div className={`${styles.page} ${styles.authPage}`}>
        <header className={styles.header}><Link to="/" aria-label="Compose home"><ComposeLogo palette="theme" width={136} label=""/></Link><Link to="/login" className={styles.backLink}>← Back to sign in</Link></header>
        <main className={styles.card}><AuthCompanion showPassword={show}/>
            <section className={styles.formPanel} aria-labelledby="recovery-title">
                <h1 id="recovery-title">{resetting ? 'Reset your password' : 'Forgot your password?'}</h1>
                <p className={styles.description}>{resetting ? 'Choose a new password for your Compose account.' : 'Enter your account email. We’ll send a link to reset your password.'}</p>
                {message && <p className={formStyles.success} role="status">{message}</p>}
                {error && <p className={formStyles.error} role="alert">{error}</p>}
                {resetting && !validToken ? <p className={formStyles.error}>This link is missing or invalid. <Link to="/forgot-password">Request a new reset link</Link>.</p> : !complete && <form className={`${formStyles.form} ${formStyles.authForm}`} onSubmit={submit} aria-busy={busy}>
                    <fieldset className={formStyles.fields} disabled={busy} aria-label={resetting ? 'New password' : 'Recovery email'}>
                        {resetting ? <>
                            <div className={formStyles.field}><label htmlFor="reset-password">New password</label><div className={formStyles.passwordField}>
                                <input id="reset-password" name="password" type={show ? 'text' : 'password'} autoComplete="new-password" minLength={15} maxLength={128} required onChange={checkPasswords} aria-describedby="reset-hint"/>
                                <button className={formStyles.passwordToggle} type="button" aria-pressed={show} aria-controls="reset-password reset-confirm" onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'}</button>
                            </div><p id="reset-hint" className={formStyles.hint}>Use 15–128 characters. Your other sessions will be signed out.</p></div>
                            <div className={formStyles.field}><label htmlFor="reset-confirm">Confirm new password</label><input id="reset-confirm" name="confirm_password" type={show ? 'text' : 'password'} autoComplete="new-password" minLength={15} maxLength={128} required onChange={checkPasswords}/></div>
                        </> : <div className={formStyles.field}><label htmlFor="recovery-email">Email address</label><input id="recovery-email" name="email" type="email" autoComplete="email" autoCapitalize="none" spellCheck={false} maxLength={254} placeholder="you@example.com" required/></div>}
                    </fieldset>
                    {!resetting && challenge.widget}
                    <button className={formStyles.submitButton} disabled={busy || (!resetting && !challenge.ready)}>{busy ? 'Please wait…' : resetting ? 'Update password' : 'Send reset link'}<span aria-hidden="true">→</span></button>
                </form>}
                {!resetting && <p className={styles.description}>The link expires in 30 minutes. If you signed up only with Google or GitHub, continue with that provider instead.</p>}
                {resetting && error && <p><Link to="/forgot-password">Request a new link</Link></p>}
                <p className={styles.switchPage}><Link to="/login">Back to sign in</Link> · <a href="mailto:trilogicode@gmail.com">Contact Compose Team</a></p>
            </section>
        </main>
    </div>;
}
