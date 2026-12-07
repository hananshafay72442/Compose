import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import styles from './AuthForm.module.css';

export default function LoginForm({ showPassword, onShowPasswordChange, onLogin, isSubmitting, error, message, defaultEmail = '', challenge, challengeReady = true }) {
    const errorRef = useRef(null);
    useEffect(() => { if (error) errorRef.current?.focus(); }, [error]);

    function handleSubmit(event) {
        event.preventDefault();
        if (isSubmitting || !challengeReady) return;
        const fields = new FormData(event.currentTarget);
        onLogin?.({ email: fields.get('email').trim(), password: fields.get('password') });
    }

    return (
        <form className={`${styles.form} ${styles.authForm}`} onSubmit={handleSubmit} aria-busy={isSubmitting}>
            {message && !error && <p className={styles.success} role="status">{message}</p>}
            {error && <p ref={errorRef} tabIndex={-1} className={styles.error} role="alert">{error}</p>}
            <fieldset className={styles.fields} disabled={isSubmitting} aria-label="Sign in details">
                <div className={styles.field}>
                    <label htmlFor="login-email">Email address</label>
                    <input id="login-email" name="email" type="email" placeholder="you@example.com"
                        autoComplete="username" autoCapitalize="none" spellCheck={false} inputMode="email"
                        defaultValue={defaultEmail} maxLength={254} required />
                </div>
                <div className={styles.field}>
                    <label htmlFor="login-password">Password</label>
                    <div className={styles.passwordField}>
                        <input id="login-password" name="password" type={showPassword ? 'text' : 'password'}
                            placeholder="Enter your password" autoComplete="current-password"
                            maxLength={128} required />
                        <button className={styles.passwordToggle} type="button" aria-controls="login-password"
                            aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword}
                            onClick={() => onShowPasswordChange(!showPassword)}>
                            {showPassword ? 'Hide' : 'Show'}
                        </button>
                    </div>
                </div>
            </fieldset>
            <Link to="/forgot-password" className={styles.hint}>Forgot password?</Link>
            {challenge}
            <button className={styles.submitButton} type="submit" disabled={isSubmitting || !challengeReady}>
                {isSubmitting ? 'Signing in…' : 'Sign in'}
                <span className={styles.buttonIcon} data-loading={isSubmitting} aria-hidden="true">→</span>
            </button>
        </form>
    );
}
