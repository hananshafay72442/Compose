import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import ComposeLogo from '../../brand/logo/react/ComposeLogo';
import AuthCompanion from '../../features/auth/AuthCompanion';
import LoginForm from '../../features/auth/LoginForm';
import { GoogleSignIn } from '../../features/auth/GoogleAuth';
import { useTurnstile } from '../../features/auth/Turnstile';
import { login } from '../../features/auth/authApi';
import styles from '../../features/auth/AuthPage.module.css';

export default function LoginPage() {
    const [showPassword, setShowPassword] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState('');
    const navigate = useNavigate();
    const location = useLocation();
    const challenge = useTurnstile('login');

    async function handleLogin(fields) {
        if (isSubmitting || !challenge.ready) return;
        setError('');
        setIsSubmitting(true);

        try {
            const result = await login({ ...fields, turnstile_token: challenge.token });
            const next = new URLSearchParams(location.search).get('next');
            navigate(result.user.isSupportAdmin ? '/admin' : next?.startsWith('/dashboard/') ? next : '/dashboard', { replace: true });
        } catch (error) {
            setError(error.message);
        } finally {
            setIsSubmitting(false);
            challenge.reset();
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

            <main className={styles.card}>
                <AuthCompanion showPassword={showPassword} />

                <section className={styles.formPanel} aria-labelledby="login-heading">
                    <svg className={styles.cardCutout} viewBox="0 0 360 36" preserveAspectRatio="none"
                        aria-hidden="true" focusable="false">
                        <path d="M0 1H66C92 1 104 8 120 18C140 31 157 35 180 35C203 35 220 31 240 18C256 8 268 1 294 1H360V37H0Z" />
                        <path d="M0 1H66C92 1 104 8 120 18C140 31 157 35 180 35C203 35 220 31 240 18C256 8 268 1 294 1H360" fill="none" vectorEffect="non-scaling-stroke" />
                    </svg>
                    <h1 id="login-heading">Welcome back.</h1>
                    <p className={styles.description}>Sign in to your Compose workspace.</p>

                    <LoginForm
                        challenge={challenge.widget}
                        challengeReady={challenge.ready}
                        showPassword={showPassword}
                        onShowPasswordChange={setShowPassword}
                        onLogin={handleLogin}
                        isSubmitting={isSubmitting}
                        error={error}
                        message={location.state?.message}
                        defaultEmail={location.state?.email || ''}
                    />

                    <GoogleSignIn />
                    <p className={styles.description}>New accounts created through Google are subject to our <Link to="/terms-of-service">Terms</Link> and <Link to="/privacy-policy">Privacy policy</Link>.</p>

                    <p className={styles.switchPage}>
                        New to Compose? <Link to={"/register" + location.search}>Create an account</Link>
                    </p>
                </section>
            </main>
        </div>
    );
}
