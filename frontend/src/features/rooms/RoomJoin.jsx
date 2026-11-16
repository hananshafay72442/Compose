import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { joinRoom } from './roomApi';
import styles from './Room.module.css';

export default function RoomJoin() {
    const [searchParams] = useSearchParams();
    const [token, setToken] = useState(searchParams.get('token') || '');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState('');
    const navigate = useNavigate();

    async function handleSubmit(event) {
        event.preventDefault();
        if (isSubmitting) return;
        setIsSubmitting(true);
        setError('');
        try {
            const room = await joinRoom(token);
            navigate('/dashboard/rooms/' + room.token);
        } catch (error) {
            setError(error.message);
            setIsSubmitting(false);
        }
    }

    return (
        <section className={styles.roomApp}>
            <div className={styles.roomCard}>
                <Link to="/dashboard/rooms" className={styles.backLink}>← Your rooms</Link>
                <header className={styles.roomHeader}>
                    <p className={styles.roomEyebrow}>Your team is waiting</p>
                    <h1>Join a room</h1>
                    <p className={styles.roomMuted}>Enter the 6-digit token shared by your teammate.</p>
                </header>
                <form onSubmit={handleSubmit} className={styles.roomForm} aria-busy={isSubmitting}>
                    <label className={styles.roomField} htmlFor="room-token">
                        <span>Room token</span>
                        <input id="room-token" value={token}
                            onChange={event => setToken(event.target.value)}
                            inputMode="numeric" pattern="[0-9]{6}" minLength={6} maxLength={6}
                            autoComplete="off" placeholder="e.g. 482913" required />
                    </label>
                    {error && <p className={styles.roomAlert} role="alert">{error}</p>}
                    <button type="submit" className={styles.roomBtn} disabled={isSubmitting}>
                        {isSubmitting ? 'Joining…' : 'Join room'}
                    </button>
                </form>
            </div>
        </section>
    );
}
