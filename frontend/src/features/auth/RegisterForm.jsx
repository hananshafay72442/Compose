import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import styles from './AuthForm.module.css';

export default function RegisterForm({ showPassword, onShowPasswordChange, onRegister, isSubmitting, error,
    verifiedEmail = false, initialName = '', googleSignup = false, challenge, challengeReady = true }) {
    const [passwordsDiffer, setPasswordsDiffer] = useState(false);
    const [confirmTouched, setConfirmTouched] = useState(false);
    const errorRef = useRef(null);
    const showMismatch = confirmTouched && passwordsDiffer;
    useEffect(() => { if (error) errorRef.current?.focus(); }, [error]);

    function checkPasswords(event) {
        const fields = event.currentTarget.form.elements;
        const password = fields.namedItem('password');
        const confirmation = fields.namedItem('confirm_password');
        const different = Boolean(confirmation.value && confirmation.value !== password.value);
        confirmation.setCustomValidity(different ? 'Passwords must match.' : '');
        setPasswordsDiffer(different);
    }

    function handleSubmit(event) {
        event.preventDefault();
        if (isSubmitting || !challengeReady) return;
        const fields = new FormData(event.currentTarget);
        const profile = {
            name: fields.get('name').trim(),
            accepted_terms: fields.get('accepted_terms') === 'on',
            acknowledged_privacy: fields.get('acknowledged_privacy') === 'on',
            notifications_enabled: fields.get('notifications_enabled') === 'on',
        };
        onRegister(googleSignup ? { ...profile, google_signup: true } : {
            ...profile,
            email: fields.get('email')?.trim() || '',
            password: fields.get('password'),
            confirm_password: fields.get('confirm_password'),
        });
    }

    return (
        <form className={`${styles.form} ${styles.authForm}`} onSubmit={handleSubmit} aria-busy={isSubmitting}>
            {error && <p ref={errorRef} tabIndex={-1} className={styles.error} role="alert">{error}</p>}
            <fieldset className={styles.fields} disabled={isSubmitting} aria-label="Account details">
                <div className={styles.field}>
                    <label htmlFor="register-name">Full name</label>
                    <input id="register-name" name="name" type="text" placeholder="Your full name"
                        autoComplete="name" maxLength={100} defaultValue={initialName} required />
                </div>
                {!verifiedEmail && <div className={styles.field}>
                    <label htmlFor="register-email">Email address</label>
                    <input id="register-email" name="email" type="email" placeholder="you@example.com"
                        autoComplete="email" autoCapitalize="none" spellCheck={false} inputMode="email"
                        maxLength={254} required />
                </div>}
                {!googleSignup && <><div className={styles.field}>
                    <label htmlFor="register-password">Create a password</label>
                    <div className={styles.passwordField}>
                        <input id="register-password" name="password" type={showPassword ? 'text' : 'password'}
                            placeholder="Choose a password" autoComplete="new-password" minLength={15}
                            maxLength={128} aria-describedby="password-hint" onChange={checkPasswords} required />
                        <button className={styles.passwordToggle} type="button"
                            aria-controls="register-password confirm-password"
                            aria-label={showPassword ? 'Hide passwords' : 'Show passwords'} aria-pressed={showPassword}
                            onClick={() => onShowPasswordChange(!showPassword)}>
                            {showPassword ? 'Hide' : 'Show'}
                        </button>
                    </div>
                    <p id="password-hint" className={styles.hint}>Use 15–128 characters.</p>
                </div>
                <div className={styles.field}>
                    <label htmlFor="confirm-password">Confirm password</label>
                    <input id="confirm-password" name="confirm_password" type={showPassword ? 'text' : 'password'}
                        placeholder="Enter your password again" autoComplete="new-password" minLength={15}
                        maxLength={128} required onChange={checkPasswords}
                        onBlur={event => { checkPasswords(event); setConfirmTouched(true); }}
                        onInvalid={() => setConfirmTouched(true)}
                        aria-invalid={showMismatch || undefined}
                        aria-describedby={showMismatch ? 'confirm-password-error' : undefined} />
                    {showMismatch && <p id="confirm-password-error" className={styles.fieldError} aria-live="polite">Passwords must match.</p>}
                </div></>}
                <div className={styles.consents}>
                    <label><input type="checkbox" name="accepted_terms" required />
                        <span>I agree to the <Link to="/terms" target="_blank" rel="noopener noreferrer">Terms of Use</Link>.</span></label>
                    <label><input type="checkbox" name="acknowledged_privacy" required />
                        <span>I have read the <Link to="/privacy" target="_blank" rel="noopener noreferrer">Privacy Policy</Link>.</span></label>
                    <label><input type="checkbox" name="notifications_enabled" />
                        <span>Enable room and deadline notifications <small>(optional)</small>.</span></label>
                    <p className={styles.hint}>You can change notifications in Settings. Device notifications need separate browser permission.</p>
                </div>
            </fieldset>
            {challenge}
            <button className={styles.submitButton} type="submit" disabled={isSubmitting || !challengeReady}>
                {isSubmitting ? 'Creating account…' : 'Create account'}
                <span className={styles.buttonIcon} data-loading={isSubmitting} aria-hidden="true">→</span>
            </button>
        </form>
    );
}
