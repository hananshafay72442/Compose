import { Link } from 'react-router';
import { RoomIcon, RoomMark } from './RoomIdentity';
import styles from './MobileRoomOverview.module.css';

const destinations = [
    ['announcements', 'Announcements', 'Updates from your room', 'announcement'],
    ['deadlines', 'Deadlines', 'See what’s due and when', 'deadlines'],
    ['library', 'Resource library', 'Documents, files and links', 'library'],
    ['meeting', 'Meetings', 'Start or join a call', 'meeting'],
    ['tools', 'Room tools', 'Tasks, boards, videos and contributions', 'tools'],
];

export default function MobileRoomOverview({ workspace, roomUrl }) {
    const recent = [...workspace.groups].sort((a, b) => (b.lastMessage?.id ?? 0) - (a.lastMessage?.id ?? 0))[0];
    const message = recent?.lastMessage;
    const meetingLive = Boolean(workspace.meeting?.active);

    return <section className={styles.page} aria-label="Room overview" data-tour="room-overview">
        <section aria-labelledby="mobile-room-conversations">
            <div className={styles.heading}>
                <h2 id="mobile-room-conversations">Conversations</h2>
                {recent && <Link to={roomUrl('groups')} preventScrollReset>All chats</Link>}
            </div>
            <Link className={styles.recent} data-tour="room-conversations" to={recent ? roomUrl('chat', recent.id) : roomUrl('groups')}
                state={recent ? { fromRoomOverview: true } : undefined} preventScrollReset>
                {recent ? <RoomMark name={recent.name} id={recent.id} /> : <span className={styles.mark}><RoomIcon name="chat" /></span>}
                <span className={styles.copy}>
                    <strong>{recent?.name || 'Open conversations'}</strong>
                    <small>{message ? (message.senderId === workspace.room.userId ? 'You' : message.senderName) + ': ' + message.text
                        : 'No messages yet'}</small>
                </span>
            </Link>
        </section>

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
    </section>;
}
