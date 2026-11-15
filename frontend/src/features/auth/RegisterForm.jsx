import styles from './AuthForm.module.css';

export default function RegisterForm({ showPassword, onShowPasswordChange, onRegister, isSubmitting, error }) {
    function handleSubmit(event) {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);

        if (onRegister) {
            onRegister({
                name: fields.get('name'),
                email: fields.get('email'),
                password: fields.get('password'),
                confirm_password: fields.get('confirm_password'),
            });
        }
    }

    return (
        <form className={styles.form} onSubmit={handleSubmit} aria-busy={isSubmitting}>
            {error && <p className={styles.error} role="alert">{error}</p>}

            <div className={styles.field}>
                <label htmlFor="register-name">Full name</label>
                <input
                    id="register-name"
                    name="name"
                    type="text"
                    placeholder="Your full name"
                    autoComplete="name"
                    maxLength={100}
                    required
                />
            </div>

            <div className={styles.field}>
                <label htmlFor="register-email">Email address</label>
                <input
                    id="register-email"
                    name="email"
                    type="email"
                    placeholder="you@example.com"
                    autoComplete="email"
                    maxLength={254}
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
                        minLength={15}
                        maxLength={128}
                        aria-describedby="password-hint"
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
                <p id="password-hint" className={styles.hint}>Use 15–128 characters.</p>
                <label htmlFor="confirm-password">Confirm password</label>
                <div className={styles.passwordField}>
                    <input
                        id="confirm-password"
                        name="confirm_password"
                        type={showPassword ? 'text' : 'password'}
                        placeholder="Confirm password"
                        autoComplete="new-password"
                        minLength={15}
                        maxLength={128}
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

            <button className={styles.submitButton} type="submit" disabled={isSubmitting}>
                {isSubmitting ? 'Creating account…' : 'Create account'} <span aria-hidden="true">→</span>
            </button>
        </form>
    );
}
