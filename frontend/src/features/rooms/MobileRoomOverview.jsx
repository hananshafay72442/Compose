import { Link } from 'react-router';
import { RoomIcon } from './RoomIdentity';
import styles from './MobileRoomOverview.module.css';

const features = [
    ['announcements','Announcements','Latest room updates','announcement'],
    ['deadlines','Deadlines','Upcoming room work','deadlines'],
    ['library','Resource library','Documents, files and links','library'],
    ['meeting','Meet','Join or start a meeting','meeting']
];

export default function MobileRoomOverview({workspace,tools,roomUrl}) {
    const recent = [...workspace.groups].sort((a,b)=>(b.lastMessage?.id || 0)-(a.lastMessage?.id || 0))[0];
    return <section className={styles.page} aria-label="Room overview">
        <h2>Recent activity</h2>
        <Link className={styles.highlight} to={recent ? roomUrl('chat',recent.id) : roomUrl('groups')}>
            <RoomIcon name="chat" size={24}/><span><strong>{recent?.name || 'Room chat'}</strong><small>{recent?.lastMessage ? recent.lastMessage.senderName + ': ' + recent.lastMessage.text : 'Open a conversation'}</small></span><span aria-hidden="true">›</span>
        </Link>
        <Link className={styles.textLink} to={roomUrl('groups')}>View all conversations</Link>
        <h2>Room tools</h2>
        <div className={styles.rows}>{[...features,...tools.map(([id,title,description])=>[id,title,description,'tools'])].map(([id,title,description,icon]) => <Link key={id} className={styles.row} to={roomUrl(id)}><RoomIcon name={icon} size={20}/><span><strong>{title}</strong><small>{description}</small></span><span aria-hidden="true">›</span></Link>)}</div>
        <Link className={styles.textLink} to={roomUrl('settings')}>Room settings</Link>
    </section>;
}
