import styles from './AuthForm.module.css';

export default function LoginForm({ showPassword, onShowPasswordChange, onLogin }) {
    function handleSubmit(event) {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);

        // The page can supply its sign-in handler when authentication is connected.
        if (onLogin) {
            onLogin({
                email: fields.get('email'),
                password: fields.get('password'),
            });
        }
    }

    return (
        <form className={styles.form} onSubmit={handleSubmit}>
            <div className={styles.field}>
                <label htmlFor="login-email">Email address</label>
                <input
                    id="login-email"
                    name="email"
                    type="email"
                    placeholder="you@example.com"
                    autoComplete="username"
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

            <button className={styles.submitButton} type="submit">
                Sign in <span aria-hidden="true">→</span>
            </button>
        </form>
    );
}
