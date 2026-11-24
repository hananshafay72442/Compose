import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import ComposeLogo from '../../brand/logo/react/ComposeLogo';
import AuthCompanion from '../../features/auth/AuthCompanion';
import RegisterForm from '../../features/auth/RegisterForm';
import { GoogleSignIn } from '../../features/auth/GoogleAuth';
import { register } from '../../features/auth/authApi';
import styles from '../../features/auth/AuthPage.module.css';

export default function RegisterPage() {
    const [showPassword, setShowPassword] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState('');
    const navigate = useNavigate();
    const location = useLocation();

    async function handleRegister(fields) {
        if (isSubmitting) return;
        setError('');
        setIsSubmitting(true);

        try {
            await register(fields);
            navigate('/login' + location.search, {
                replace: true,
                state: { message: 'Account created. You can now sign in.', email: fields.email.trim() },
            });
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
                    <ComposeLogo palette="theme" width={136} label="" />
                </Link>
                <Link to="/" className={styles.backLink}>← Back to home</Link>
            </header>

            <main className={`${styles.card} ${styles.registerCard}`}>
                <AuthCompanion showPassword={showPassword} />

                <section className={styles.formPanel} aria-labelledby="register-heading">
                    <h1 id="register-heading">Create your account.</h1>
                    <p className={styles.description}>A shared space for you and your team.</p>

                    <GoogleSignIn />

                    <RegisterForm
                        showPassword={showPassword}
                        onShowPasswordChange={setShowPassword}
                        onRegister={handleRegister}
                        isSubmitting={isSubmitting}
                        error={error}
                    />

                    <p className={styles.switchPage}>
                        Already have an account? <Link to={"/login" + location.search}>Sign in</Link>
                    </p>
                </section>
            </main>
        </div>
    );
}
