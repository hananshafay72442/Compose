import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { listRooms } from '../../features/rooms/roomApi';
import RoomPicture from '../../features/rooms/avatars/RoomPicture';
import { deadlineDate, deadlineDay, deadlineLabels, deadlineState, useDeadlineClock } from '../../features/deadlines/deadlinePresentation';
import styles from './MobileDashboard.module.css';

function Priority({ item, zone }) {
    const now = useDeadlineClock();
    const timing = deadlineDate(item.dueAt, zone, item.dueDate);
    const state = deadlineState(timing, deadlineDay(now, zone), now, item.completed);
    const date = new Date(timing.day);
    return <article className={styles.priority} data-state={state}>
        <div className={styles.cardHead}><span>Next deadline</span><strong>{deadlineLabels[state]}</strong></div>
        <div className={styles.deadlineBody}><div className={styles.dateTile} aria-hidden="true"><small>{date.toLocaleString('en',{month:'short',timeZone:'UTC'})}</small><strong>{date.getUTCDate()}</strong></div>
            <div><h3>{item.title}</h3><p>{item.roomName}</p><time dateTime={item.dueAt}>{timing.date} · {timing.time}</time></div>
        </div>
        <Link className={styles.primary} to={item.composeUrl || '/dashboard/rooms/' + encodeURIComponent(item.roomToken) + '?view=deadlines&deadline=' + encodeURIComponent(item.id)}>View deadline <span aria-hidden="true">›</span></Link>
    </article>;
}

export default function MobileDashboard({ data, loading, error, zone, firstName, retry }) {
    const [rooms,setRooms] = useState(null);
    const [roomsError,setRoomsError] = useState('');
    const [attempt,setAttempt] = useState(0);
    useEffect(() => {
        const controller = new AbortController();
        listRooms({signal:controller.signal}).then(rows => {
            if(!controller.signal.aborted) {setRooms(rows);setRoomsError('');}
        }).catch(err => {if(!controller.signal.aborted) {setRooms(null);setRoomsError(err.message || 'Could not load rooms.');}});
        return () => controller.abort();
    },[attempt]);
    const next = data?.deadlines?.[0];
    const announcement = data?.announcements?.[0];
    return <section className={styles.page} aria-label="Dashboard">
        <header><p>{new Intl.DateTimeFormat('en',{weekday:'long',day:'numeric',month:'long',timeZone:zone}).format(data?.asOf ? new Date(data.asOf) : new Date())}</p><h1>Welcome back, {firstName}.</h1></header>
        {error && <p role="alert">{error} <button type="button" onClick={retry}>Retry</button></p>}
        <section data-tour="dashboard-updates" aria-label="Upcoming work">
            {next ? <Priority item={next} zone={zone}/> : <div className={styles.priority}><p role="status">{loading ? 'Loading deadlines…' : 'No open deadlines.'}</p><Link to="/dashboard/deadlines">View deadlines</Link></div>}
        </section>
        <section><div className={styles.sectionHead}><h2>Your rooms</h2><Link to="/dashboard/rooms">View all</Link></div>
            {roomsError ? <p role="alert">{roomsError} <button type="button" onClick={() => setAttempt(n=>n+1)}>Retry</button></p> : !rooms ? <p role="status">Loading rooms…</p> : !rooms.length ? <p>No rooms yet.</p> : <div className={styles.rows}>{rooms.slice(0,3).map(room => <Link key={room.token} className={styles.row} to={'/dashboard/rooms/'+encodeURIComponent(room.token)}>
                <RoomPicture avatar={room.avatar} preset={room.preset} className={styles.roomPicture}/><span><strong>{room.roomName}</strong><small>{room.memberCount} {room.memberCount === 1 ? 'member' : 'members'}</small></span><span aria-hidden="true">›</span>
            </Link>)}</div>}
        </section>
        <section><h2>Quick actions</h2><div className={styles.actions} data-tour="room-actions"><Link to="/dashboard/rooms/new"><span aria-hidden="true">＋</span>Create room</Link><Link to="/dashboard/rooms/join"><span aria-hidden="true">↪</span>Join room</Link></div></section>
        {announcement && <section><h2>Latest announcement</h2><Link className={styles.row} to={'/dashboard/rooms/'+encodeURIComponent(announcement.roomToken)+'?view=announcements&announcement='+encodeURIComponent(announcement.id)}><span><strong>{announcement.title}</strong><small>{announcement.roomName}</small></span><span aria-hidden="true">›</span></Link></section>}
    </section>;
}
