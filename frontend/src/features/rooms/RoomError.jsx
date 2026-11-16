import { Link, useLocation, useRouteError } from 'react-router';
import styles from './Room.module.css';

export default function RoomError() {
    const error = useRouteError();
    const location = useLocation();

    return (
        <section className={styles.roomApp}>
            <div className={styles.roomCard}>
                <header className={styles.roomHeader}>
                    <h1>Could not open rooms</h1>
                    <p role="alert" className={styles.roomMuted}>
                        {error.message || 'Please try again.'}
                    </p>
                </header>
                <div className={styles.roomActions}>
                    <Link to={location.pathname + location.search} className={styles.roomBtn}>Try again</Link>
                    <Link to="/dashboard/rooms/join" className={styles.backLink}>Join with a token</Link>
                </div>
            </div>
        </section>
    );
}
