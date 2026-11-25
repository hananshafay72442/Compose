import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { listRooms } from '../../features/rooms/roomApi';
import Skeleton from '../../components/Skeleton';
import RoomDataError from '../../features/rooms/RoomDataError';
import RoomPicture from '../../features/rooms/avatars/RoomPicture';
import { roomType } from '../../features/rooms/avatars/roomPictures';
import RoomIllustration from '../../components/RoomIllustration';
import styles from './RoomPage.module.css';

export default function RoomPage() {
    const [rooms, setRooms] = useState(null);
    const [error, setError] = useState(null);
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
        const controller = new AbortController();
        listRooms({ signal: controller.signal }).then(setRooms).catch(err => {
            if (!controller.signal.aborted) setError(err);
        });
        return () => controller.abort();
    }, [attempt]);

    return (
        <section className={styles.page}>
            <header className={styles.heading}>
                <div>
                    <h1>Your rooms</h1>
                    <p>Bring your team, ideas, and work together.</p>
                </div>
                <div className={styles.actions}>
                    <Link to="/dashboard/rooms/new" className={styles.newButton}>
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                            <rect x="3" y="3" width="18" height="18" rx="4" />
                            <path d="M12 7v10M7 12h10" />
                        </svg>
                        New
                    </Link>
                    <Link to="/dashboard/rooms/join" className={styles.joinButton}>
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M14 4h6v16h-6M3 12h12m-5-5 5 5-5 5" />
                        </svg>
                        Join
                    </Link>
                </div>
            </header>

            {error ? <RoomDataError error={error} retry={() => { setError(null); setAttempt(value => value + 1); }} />
            : !rooms ? <Skeleton /> : rooms.length === 0 ? (
                <div className={styles.emptyState}>
                    <RoomIllustration className={styles.emptyStateArt} />
                    <h2>Your next idea needs a room</h2>
                    <p>Create a room or join your team using the buttons above.</p>
                </div>
            ) : (
                <div className={styles.grid} aria-label="Your rooms">
                    {rooms.map(room => (
                        <Link key={room.token} to={'/dashboard/rooms/' + room.token} className={styles.card}>
                            <div className={styles.cardTop}>
                                <RoomPicture avatar={room.avatar} preset={room.preset} className={styles.icon} />
                                <span className={styles.badge}>{roomType(room.preset).label}</span>
                            </div>
                            <h2>{room.roomName}</h2>
                            <p>{room.description || 'A shared space for your team.'}</p>
                            <div className={styles.meta}>
                                <span>{room.memberCount} {room.memberCount === 1 ? 'member' : 'members'}</span>
                                <span>{room.isOwner ? 'Owner' : 'Member'}</span>
                            </div>
                        </Link>
                    ))}
                </div>
            )}
        </section>
    );
}
