import { Link } from 'react-router';
import { RoomIcon } from './RoomIdentity';
import styles from './MobileRoomOverview.module.css';

const destinations = [
    ['announcements', 'Announcements', 'Updates from your room', 'announcement'],
    ['deadlines', 'Deadlines', 'See what’s due and when', 'deadlines'],
    ['library', 'Resource library', 'Documents, files and links', 'library'],
    ['meeting', 'Meetings', 'Start or join a call', 'meeting'],
    ['tools', 'Room tools', 'Tasks, boards, videos and contributions', 'tools'],
];

export default function MobileRoomOverview({ workspace, roomUrl, children }) {
    const meetingLive = Boolean(workspace.meeting?.active);

    return <section className={styles.page} aria-label="Room overview" data-tour="room-overview">
        <section aria-labelledby="mobile-room-work">
            <div className={styles.heading}><h2 id="mobile-room-work">In this room</h2></div>
            <ul className={styles.rows}>
                {destinations.map(([id, title, description, icon]) => <li key={id}>
                    <Link className={styles.row} data-tour={`room-${id}`} to={roomUrl(id)} preventScrollReset>
                        <span className={styles.mark}><RoomIcon name={icon} /></span>
                        <span className={styles.copy}>
                            <strong>{title}</strong>
                            {id === 'meeting' && meetingLive ? <small className={styles.live}>Meeting in progress</small>
                                : <small>{id === 'tools' && workspace.room.preset === 'university'
                                    ? 'GPA calculator, tasks, boards and videos' : description}</small>}
                        </span>
                        <RoomIcon name="forward" size={18} />
                    </Link>
                </li>)}
            </ul>
        </section>
        {children}
    </section>;
}
