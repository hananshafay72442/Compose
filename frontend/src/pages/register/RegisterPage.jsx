import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import ComposeLogo from '../../brand/logo/react/ComposeLogo';
import AuthCompanion from '../../features/auth/AuthCompanion';
import RegisterForm from '../../features/auth/RegisterForm';
import { GoogleSignIn } from '../../features/auth/GoogleAuth';
import { register, requestVerification, verificationStatus, registrationContext } from '../../features/auth/authApi';
import { api } from '../../api';
import formStyles from '../../features/auth/AuthForm.module.css';
import styles from '../../features/auth/AuthPage.module.css';

export default function RegisterPage() {
    const [showPassword, setShowPassword] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState('');
    const navigate = useNavigate();
    const location = useLocation();
    const completing = location.pathname === '/complete-account';
    const finishing = location.pathname === '/verify-email' || completing;
    const link = new URLSearchParams(location.hash.slice(1));
    const verificationToken = !completing && finishing ? link.get('token') : null;
    const [identity, setIdentity] = useState(null);
    const [needsSignIn, setNeedsSignIn] = useState(false);
    const candidate = identity?.next || link.get('next') || new URLSearchParams(location.search).get('next');
    const next = candidate && /^\/dashboard(?:[/?]|$)/.test(candidate) && !candidate.includes('\\') ? candidate : '/dashboard';
    const nextQuery = next ? '?' + new URLSearchParams({ next }) : '';
    const [verificationRequired, setVerificationRequired] = useState(null);
    const [loadTestMode, setLoadTestMode] = useState(false);
    const [mailSent, setMailSent] = useState(false);

    useEffect(() => {
        if (!finishing || (!completing && !verificationToken)) return;
        let alive = true;
        registrationContext(verificationToken).then(data => {
            if (!alive) return;
            if (data.source === 'account' && data.hasPassword) navigate('/dashboard/profile', { replace: true });
            else setIdentity(data);
        }).catch(err => { if (alive) setError(err.message); });
        return () => { alive = false; };
    }, [finishing, completing, verificationToken, navigate]);

    useEffect(() => {
        if (finishing) return;
        const controller = new AbortController();
        verificationStatus(controller.signal)
            .then(data => {setVerificationRequired(data.required === true);setLoadTestMode(data.loadTestMode === true);})
            .catch(err => {
                if (!controller.signal.aborted) setError(err.message);
            });
        return () => controller.abort();
    }, [finishing]);

    async function handleVerificationRequest(event) {
        event.preventDefault();
        const email = new FormData(event.currentTarget).get('email').trim();
        if (isSubmitting) return;
        setError('');
        setIsSubmitting(true);
        try {
            await requestVerification(email, next);
            setMailSent(true);
        } catch (err) {
            setMailSent(false);
            setError(err.message);
        } finally {
            setIsSubmitting(false);
        }
    }

    async function handleRegister(fields) {
        if (isSubmitting) return;
        setError('');
        setIsSubmitting(true);

        try {
            if (identity?.source === 'account') {
                await api('/account/setup', { method: 'POST', body: fields });
                navigate('/dashboard/profile', { replace: true, state: { message: 'Password added. Your other sessions have been signed out.' } });
                return;
            }
            const payload = verificationToken ? { ...fields, verification_token: verificationToken } : fields;
            const result = await register(payload);
            if (result.signedIn) { navigate(next, { replace: true }); return; }
            navigate('/login' + nextQuery, {
                replace: true,
                state: {
                    message: finishing ? 'Email verified. You can now sign in.' : 'Account created. You can now sign in.',
                    email: result.user.email,
                },
            });
        } catch (error) {
            setError(error.message);
            if (error.status === 403) setNeedsSignIn(true);
        } finally {
            setIsSubmitting(false);
        }
    }

    return (
        <div className={`${styles.page} ${styles.authPage}`}>
            <header className={styles.header}>
                <Link to="/" aria-label="Compose home">
                    <ComposeLogo palette="theme" width={136} label="" />
                </Link>
                <Link to="/" className={styles.backLink}>← Back to home</Link>
            </header>

            <main className={`${styles.card} ${styles.registerCard}`}>
                <AuthCompanion showPassword={showPassword} />

                <section className={styles.formPanel} aria-labelledby="register-heading">
                    <svg className={styles.cardCutout} viewBox="0 0 360 36" preserveAspectRatio="none"
                        aria-hidden="true" focusable="false">
                        <path d="M0 1H66C92 1 104 8 120 18C140 31 157 35 180 35C203 35 220 31 240 18C256 8 268 1 294 1H360V37H0Z" />
                        <path d="M0 1H66C92 1 104 8 120 18C140 31 157 35 180 35C203 35 220 31 240 18C256 8 268 1 294 1H360" fill="none" vectorEffect="non-scaling-stroke" />
                    </svg>
                    <h1 id="register-heading">{identity?.source === 'account' ? 'Finish setting up your account.' : finishing ? 'Finish creating your account.' : 'Create your account.'}</h1>
                    <p className={styles.description}>
                        {finishing ? 'Confirm your name, create a password, and review your account choices.' : 'A shared space for you and your team.'}
                    </p>

                    {loadTestMode && !finishing && <p className={formStyles.hint}>Test registration only: use loadtest-yourname@example.com. No verification email will be sent.</p>}

                    {identity && <p className={formStyles.success}>{identity.source === 'account' ? 'Your account' : 'Verified email'}: {identity.email}</p>}
                    {needsSignIn && <p className={formStyles.error} role="alert">For your security, sign in again before adding a password.{' '}
                        <a href="/api/auth/google/reauth">Continue with Google</a>
                    </p>}
                    {finishing && new URLSearchParams(location.search).has('google') && <p className={formStyles.error} role="alert">Google could not confirm this account. Try again with the Google account linked to Compose.</p>}
                    {finishing && !completing && !verificationToken ? (
                        <p className={formStyles.error} role="alert">This verification link is incomplete.</p>
                    ) : (finishing && identity) || verificationRequired === false ? (
                        <RegisterForm
                            key={identity?.email || 'register'}
                            verifiedEmail={finishing}
                            initialName={identity?.name || ''}
                            initialNotifications={identity?.notificationsEnabled === true}
                            completingAccount={identity?.source === 'account'}
                            showPassword={showPassword}
                            onShowPasswordChange={setShowPassword}
                            onRegister={handleRegister}
                            isSubmitting={isSubmitting}
                            error={error}
                        />
                    ) : finishing ? (
                        error ? <p className={formStyles.error} role="alert">{error} <Link to="/register">Start again</Link></p> : <p role="status">Checking your verified identity…</p>
                    ) : verificationRequired ? (
                        <form className={`${formStyles.form} ${formStyles.authForm}`} onSubmit={handleVerificationRequest} aria-busy={isSubmitting}>
                            {mailSent && <p className={formStyles.success} role="status">
                                Check your inbox and spam folder for an email from Compose. Open the link to finish creating your account. You can resend the link after a minute.
                            </p>}
                            {error && <p className={formStyles.error} role="alert">{error}</p>}
                            <div className={formStyles.field}>
                                <label htmlFor="verify-address">Email address</label>
                                <input id="verify-address" name="email" type="email" autoComplete="email"
                                    placeholder="you@example.com" maxLength={254} required disabled={isSubmitting} />
                            </div>
                            <button className={formStyles.submitButton} type="submit" disabled={isSubmitting}>
                                {isSubmitting ? 'Sending…' : mailSent ? 'Resend verification link' : 'Send verification link'}
                                <span className={formStyles.buttonIcon} data-loading={isSubmitting} aria-hidden="true">→</span>
                            </button>
                        </form>
                    ) : error ? (
                        <p className={formStyles.error} role="alert">{error} Reload to try again.</p>
                    ) : <p role="status">Loading signup options…</p>}

                    {!finishing && <GoogleSignIn />}

                    {finishing && !completing && (
                        <p className={styles.switchPage}>
                            <Link to={'/register' + nextQuery}>Request a new verification link</Link>
                        </p>
                    )}
                    {completing && identity?.source === 'google' && <p className={styles.switchPage}>
                        <Link to="/register">Use another account</Link>
                    </p>}
                    {!finishing && (
                        <p className={styles.switchPage}>
                            Already have an account? <Link to={'/login' + nextQuery}>Sign in</Link>
                        </p>
                    )}
                </section>
            </main>
        </div>
    );
}
