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
            <svg width="32" height="32" viewBox="0 0 32 32" fill="none" stroke="currentColor"
                strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <g className={styles.door}>
                    <path d="M3 26h11M5 26V6a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v7" />
                    <path d="M5 5l9 3v21l-9-3Z" fill="currentColor" />
                    <circle cx="11" cy="18" r="1.35" fill="var(--action)" stroke="none" />
                    <circle cx="24" cy="22" r="7" fill="currentColor" stroke="none" />
                </g>
                <path className={styles.plus} d="M24 18.5v7M20.5 22h7" vectorEffect="non-scaling-stroke" />
            </svg>
        </button>
        <nav className={styles.menu} id={id} popover="auto" aria-label="Room actions">
            <RoomLinks />
        </nav>
    </div>;
}
