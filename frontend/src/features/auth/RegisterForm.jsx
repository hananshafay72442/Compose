import styles from './AuthForm.module.css';

export default function RegisterForm({ showPassword, onShowPasswordChange, onRegister }) {
    function handleSubmit(event) {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);

        if (onRegister) {
            onRegister({
                email: fields.get('email'),
                password: fields.get('password'),
            });
        }
    }

    return (
        <form className={styles.form} onSubmit={handleSubmit}>
            <div className={styles.field}>
                <label htmlFor="register-email">Email address</label>
                <input
                    id="register-email"
                    name="email"
                    type="email"
                    placeholder="you@example.com"
                    autoComplete="email"
                    required
                />
            </div>

            <div className={styles.field}>
                <label htmlFor="register-password">Create a password</label>
                <div className={styles.passwordField}>
                    <input
                        id="register-password"
                        name="password"
                        type={showPassword ? 'text' : 'password'}
                        placeholder="Choose a password"
                        autoComplete="new-password"
                        required
                    />
                    <button
                        className={styles.passwordToggle}
                        type="button"
                        aria-controls="register-password"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        aria-pressed={showPassword}
                        onClick={() => onShowPasswordChange(!showPassword)}
                    >
                        {showPassword ? 'Hide' : 'Show'}
                    </button>
                </div>
                <label htmlFor="confirm-password">Confirm password</label>
                <div className={styles.passwordField}>
                    <input
                        id="confirm-password"
                        name="confirm-password"
                        type={showPassword ? 'text' : 'password'}
                        placeholder="Confirm password"
                        autoComplete="confirm-password"
                        required
                    />
                    <button
                        className={styles.passwordToggle}
                        type="button"
                        aria-controls="confirm-password"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        aria-pressed={showPassword}
                        onClick={() => onShowPasswordChange(!showPassword)}
                    >
                        {showPassword ? 'Hide' : 'Show'}
                    </button>
                </div>
            </div>

            <button className={styles.submitButton} type="submit">
                Create account <span aria-hidden="true">→</span>
            </button>
        </form>
    );
}
