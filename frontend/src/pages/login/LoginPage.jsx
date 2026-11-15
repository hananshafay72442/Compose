import { Link } from 'react-router'
import styles from '../../features/auth/AuthPage.module.css'
import LoginForm from '../../features/auth/LoginForm'

export default function LoginPage() {
    return (
        <div className={styles.page}>
            <main className={styles.card}>
                <h1>Sign In to Compose</h1>
                <LoginForm />
                <Link to="/register">Create an account</Link>
            </main>
        </div>
    );
}