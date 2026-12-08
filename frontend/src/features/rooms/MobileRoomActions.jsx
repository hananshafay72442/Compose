import { Link } from 'react-router';
import { RoomIcon } from './RoomIdentity';
import styles from './MobileRoomActions.module.css';

export default function MobileRoomActions({ className = '' }) {
    return <div className={`${styles.actions} ${className}`} data-tour="room-actions">
        <Link className={styles.create} to="/dashboard/rooms/new">
            <RoomIcon name="add" size={19} /> Create room
        </Link>
        <Link className={styles.join} to="/dashboard/rooms/join">
            <RoomIcon name="join" size={19} /> Join room
        </Link>
    </div>;
}
