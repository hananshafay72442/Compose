import { useState } from 'react';
import { Link } from 'react-router';
import ComposeLogo from '../../brand/logo/react/ComposeLogo';
import AuthCompanion from '../../features/auth/AuthCompanion';
import LoginForm from '../../features/auth/LoginForm';
import styles from '../../features/auth/AuthPage.module.css';

export default function LoginPage() {
    // The form and avatar share this one password-visibility state.
    const [showPassword, setShowPassword] = useState(false);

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
                    <p className={styles.eyebrow}>YOUR WORKSPACE AWAITS</p>
                    <h1 id="login-heading">Welcome back.</h1>
                    <p className={styles.description}>Pick up your ideas right where you left them.</p>

                    <LoginForm
                        showPassword={showPassword}
                        onShowPasswordChange={setShowPassword}
                    />

                    <p className={styles.switchPage}>
                        New to Compose? <Link to="/register">Create an account <span aria-hidden="true">↗</span></Link>
                    </p>
                </section>
            </main>
            <p className={styles.footer}>A little structure. More room to create.</p>
        </div>
    );
}
