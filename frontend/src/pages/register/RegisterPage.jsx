import { Link } from 'react-router';
import styles from '../../features/auth/AuthPage.module.css'
import RegisterForm from '../../features/auth/RegisterForm.jsx';

export default function RegisterPage() {
    return (
        <div className={styles.page}>
            <main className={styles.card}>
                <h1>Create your Compose account</h1>
                <RegisterForm />
                <Link to="/login">Already have an account? Sign in</Link>
            </main>
        </div>
    );
}