import { useState } from 'react';
import styles from './AuthForm.module.css'

export default function RegisterForm({ onLogin }) {
    const [showPassword, setShowPassword] = useState(false);

    function handleSubmit(event) {
        event.preventDefault();
        
        const fields = new FormData(event.currentTarget);

        onLogin({
            email: fields.get('email'),
            password: fields.get('password'),
        });
    }

    return (
        <form onSubmit={handleSubmit}>
            <div>
                <label htmlFor="login-email">Email</label>
                <input 
                    id="login-email"
                    name="email"
                    type="email"
                    autoComplete="username"
                    required 
                />
            </div>

            <div>
                <label htmlFor="login-password">Password</label>

                <input
                    id="login-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                />

                <button
                    type="button"
                    aria-controls="login-password"
                    onClick={() => setShowPassword((visible) => !visible)}
                >
                    {showPassword ? 'Hide password' : 'Show password'}
                </button>
            </div>

            <button type="submit">Sign in</button>
        </form>
    );
}