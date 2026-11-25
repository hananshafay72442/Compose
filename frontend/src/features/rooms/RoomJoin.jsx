import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { joinRoom } from './roomApi';
import styles from './Room.module.css';

export default function RoomJoin() {
    const [searchParams] = useSearchParams();
    const [token, setToken] = useState(searchParams.get('token') || '');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState('');
    const [pending, setPending] = useState(false);
    const navigate = useNavigate();

    async function handleSubmit(event) {
        event.preventDefault();
        if (isSubmitting) return;
        setIsSubmitting(true);
        setError('');
        setPending(false);
        try {
            const room = await joinRoom(token);
            if (room.status === 'pending') setPending(true);
            else navigate('/dashboard/rooms/' + room.token);
        } catch (error) {
            setError(error.message);
        } finally {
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
                    <p className={styles.roomMuted}>Enter the invitation code shared by your teammate.</p>
                </header>
                <form onSubmit={handleSubmit} className={styles.roomForm} aria-busy={isSubmitting}>
                    <label className={styles.roomField} htmlFor="room-token">
                        <span>Room token</span>
                        <input id="room-token" value={token}
                            onChange={event => { setToken(event.target.value); setPending(false); }}
                            pattern="([0-9]{6}|[A-Fa-f0-9]{16})" minLength={6} maxLength={16}
                            autoComplete="off" placeholder="e.g. 482913" required />
                    </label>
                    {error && <p className={styles.roomAlert} role="alert">{error}</p>}
                    {pending && <p className={styles.roomMuted} role="status">Your request is waiting for a room admin. Check back after it has been reviewed.</p>}
                    <button type="submit" className={styles.roomBtn} disabled={isSubmitting}>
                        {isSubmitting ? 'Checking…' : pending ? 'Check request' : 'Join room'}
                    </button>
                </form>
            </div>
        </section>
    );
}
