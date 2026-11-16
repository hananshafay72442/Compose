import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import ComposeLogo from '../../brand/logo/react/ComposeLogo';
import AuthCompanion from '../../features/auth/AuthCompanion';
import LoginForm from '../../features/auth/LoginForm';
import { login } from '../../features/auth/authApi';
import styles from '../../features/auth/AuthPage.module.css';

export default function LoginPage() {
    const [showPassword, setShowPassword] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState('');
    const navigate = useNavigate();
    const location = useLocation();

    async function handleLogin(fields) {
        if (isSubmitting) return;
        setError('');
        setIsSubmitting(true);

        try {
            await login(fields);
            const next = new URLSearchParams(location.search).get('next');
            navigate(next?.startsWith('/dashboard/') ? next : '/dashboard', { replace: true });
        } catch (error) {
            setError(error.message);
        } finally {
            setIsSubmitting(false);
        }
    }

    return (
        <div className={styles.page}>
            <header className={styles.header}>
                <Link to="/" aria-label="Compose home">
                    <ComposeLogo palette="violet" width={136} label="" />
                </Link>
                <Link to="/" className={styles.backLink}>← Back to home</Link>
            </header>

            <main className={styles.card}>
                <AuthCompanion showPassword={showPassword} />

                <section className={styles.formPanel} aria-labelledby="login-heading">
                    <p className={styles.eyebrow}>YOUR WORKSPACE</p>
                    <h1 id="login-heading">Welcome back.</h1>
                    <p className={styles.description}>Pick up your ideas right where you left them.</p>

                    <LoginForm
                        showPassword={showPassword}
                        onShowPasswordChange={setShowPassword}
                        onLogin={handleLogin}
                        isSubmitting={isSubmitting}
                        error={error}
                        message={location.state?.message}
                    />

                    <p className={styles.switchPage}>
                        New to Compose? <Link to={"/register" + location.search}>Create an account <span aria-hidden="true">↗</span></Link>
                    </p>
                </section>
            </main>
            <p className={styles.footer}>A little structure. More room to create.</p>
        </div>
    );
}
