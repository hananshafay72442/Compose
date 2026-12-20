import { useId } from 'react';
import { Link } from 'react-router';
import { RoomIcon } from './RoomIdentity';
import styles from './MobileRoomActions.module.css';

function RoomLinks() {
    return <>
        <Link className={styles.create} to="/dashboard/rooms/new">
            <RoomIcon name="add" size={19} /> Create room
        </Link>
        <Link className={styles.join} to="/dashboard/rooms/join">
            <RoomIcon name="join" size={19} /> Join room
        </Link>
    </>;
}

export default function MobileRoomActions({ className = '' }) {
    return <div className={`${styles.actions} ${className}`} data-tour="room-actions">
        <RoomLinks />
    </div>;
}

export function FloatingRoomActions() {
    const id = useId();
    return <div className={styles.floating} data-tab-swipe-ignore>
        <button type="button" className={styles.toggle} popoverTarget={id}
            aria-label="Create or join a room" data-tour="room-actions">
            <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 4v16M4 12h16" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
            </svg>
        </button>
        <nav className={styles.menu} id={id} popover="auto" aria-label="Room actions">
            <RoomLinks />
        </nav>
    </div>;
}
