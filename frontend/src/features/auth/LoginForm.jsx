import styles from './AuthForm.module.css';

export default function LoginForm({ showPassword, onShowPasswordChange, onLogin, isSubmitting, error, message }) {
    function handleSubmit(event) {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);

        if (onLogin) {
            onLogin({
                email: fields.get('email'),
                password: fields.get('password'),
            });
        }
    }

    return (
        <form className={styles.form} onSubmit={handleSubmit} aria-busy={isSubmitting}>
            {message && <p className={styles.success} role="status">{message}</p>}
            {error && <p className={styles.error} role="alert">{error}</p>}
            <div className={styles.field}>
                <label htmlFor="login-email">Email address</label>
                <input
                    id="login-email"
                    name="email"
                    type="email"
                    placeholder="you@example.com"
                    autoComplete="username"
                    maxLength={254}
                    required
                />
            </div>

            <div className={styles.field}>
                <label htmlFor="login-password">Password</label>
                <div className={styles.passwordField}>
                    <input
                        id="login-password"
                        name="password"
                        type={showPassword ? 'text' : 'password'}
                        placeholder="Enter your password"
                        autoComplete="current-password"
                        maxLength={128}
                        required
                    />
                    <button
                        className={styles.passwordToggle}
                        type="button"
                        aria-controls="login-password"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        aria-pressed={showPassword}
                        onClick={() => onShowPasswordChange(!showPassword)}
                    >
                        {showPassword ? 'Hide' : 'Show'}
                    </button>
                </div>
            </div>

            <button className={styles.submitButton} type="submit" disabled={isSubmitting}>
                {isSubmitting ? 'Signing in…' : 'Sign in'} <span aria-hidden="true">→</span>
            </button>
        </form>
    );
}
