import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import ComposeLogo from '../../brand/logo/react/ComposeLogo';
import AuthCompanion from '../../features/auth/AuthCompanion';
import RegisterForm from '../../features/auth/RegisterForm';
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
                state: { message: 'Account created. You can now sign in.' },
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
                    <ComposeLogo palette="violet" width={136} label="" />
                </Link>
                <Link to="/" className={styles.backLink}>← Back to home</Link>
            </header>

            <main className={styles.card}>
                <AuthCompanion showPassword={showPassword} />

                <section className={styles.formPanel} aria-labelledby="register-heading">
                    <p className={styles.eyebrow}>START SOMETHING TOGETHER</p>
                    <h1 id="register-heading">Your next chapter.</h1>
                    <p className={styles.description}>Create your Compose account and make space for your ideas.</p>

                    <RegisterForm
                        showPassword={showPassword}
                        onShowPasswordChange={setShowPassword}
                        onRegister={handleRegister}
                        isSubmitting={isSubmitting}
                        error={error}
                    />

                    <p className={styles.switchPage}>
                        Already have an account? <Link to={"/login" + location.search}>Sign in <span aria-hidden="true">↗</span></Link>
                    </p>
                </section>
            </main>
            <p className={styles.footer}>A little structure. More room to create.</p>
        </div>
    );
}
