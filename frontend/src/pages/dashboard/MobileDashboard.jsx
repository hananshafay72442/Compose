import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { listRooms } from '../../features/rooms/roomApi';
import RoomIllustration from '../../components/RoomIllustration';
import RoomPicture from '../../features/rooms/avatars/RoomPicture';
import MobileRoomActions from '../../features/rooms/MobileRoomActions';
import { RoomIcon } from '../../features/rooms/RoomIdentity';
import { deadlineDate, deadlineDay, deadlineLabels, deadlineState, useDeadlineClock } from '../../features/deadlines/deadlinePresentation';
import styles from './MobileDashboard.module.css';

function Priority({ item, zone }) {
    const now = useDeadlineClock();
    const timing = deadlineDate(item.dueAt, zone, item.dueDate);
    const state = deadlineState(timing, deadlineDay(now, zone), now, item.completed);
    const date = new Date(timing.day);

    return <Link className={styles.priority} data-state={state}
        to={item.composeUrl || '/dashboard/rooms/' + encodeURIComponent(item.roomToken) + '?view=deadlines&deadline=' + encodeURIComponent(item.id)}>
        <div className={styles.dateTile} aria-hidden="true">
            <strong>{date.getUTCDate()}</strong>
            <small>{date.toLocaleString('en', { month: 'short', timeZone: 'UTC' })}</small>
        </div>
        <div className={styles.deadlineBody}>
            <span className={styles.status}>{deadlineLabels[state]}</span>
            <h3>{item.title}</h3>
            <p>{item.roomName}</p>
            <time dateTime={item.dueAt}>{timing.date} · {timing.time}</time>
        </div>
        <RoomIcon name="forward" size={18} />
    </Link>;
}

export default function MobileDashboard({ data, loading, error, zone, firstName, retry }) {
    const [rooms, setRooms] = useState(null);
    const [roomsError, setRoomsError] = useState('');
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        listRooms({ signal: controller.signal }).then(rows => {
            if (!controller.signal.aborted) {
                setRooms(rows);
                setRoomsError('');
            }
        }).catch(err => {
            if (!controller.signal.aborted) setRoomsError(err.message || 'Could not load rooms.');
        });
        return () => controller.abort();
    }, [attempt]);

    const today = new Intl.DateTimeFormat('en', {
        weekday: 'long', day: 'numeric', month: 'long', timeZone: zone,
    }).format(data?.asOf ? new Date(data.asOf) : new Date());
    const next = data?.deadlines?.[0];
    const announcement = data?.announcements?.[0];

    return <section className={styles.page} aria-label="Dashboard">
        <header className={styles.welcome}>
            <div className={styles.welcomeMain}>
                <div className={styles.welcomeCopy}>
                    <p>{today}</p>
                    <h1>Welcome back, <span>{firstName}.</span></h1>
                </div>
                <RoomIllustration className={styles.welcomeArt} />
            </div>
            <MobileRoomActions className={styles.welcomeActions} />
        </header>

        {error && <p className={styles.feedback} role="alert">{error} <button type="button" onClick={retry}>Retry</button></p>}
        <section data-tour="dashboard-updates" aria-labelledby="mobile-next-deadline">
            <div className={styles.sectionHead}>
                <h2 id="mobile-next-deadline">Next deadline</h2>
                <Link to="/dashboard/deadlines">All deadlines <RoomIcon name="forward" size={15} /></Link>
            </div>
            {next ? <Priority item={next} zone={zone} /> : <div className={styles.empty} role="status">
                <span className={styles.mark}><RoomIcon name="deadlines" /></span>
                <p>{loading ? 'Loading deadlines…' : error ? 'Deadlines are unavailable.' : 'You have no open deadlines.'}</p>
            </div>}
        </section>

        <section aria-labelledby="mobile-your-rooms">
            <div className={styles.sectionHead}>
                <h2 id="mobile-your-rooms">Your rooms</h2>
                <Link to="/dashboard/rooms">All rooms <RoomIcon name="forward" size={15} /></Link>
            </div>
            {roomsError ? <p className={styles.feedback} role="alert">{roomsError} <button type="button" onClick={() => setAttempt(value => value + 1)}>Retry</button></p>
                : !rooms?.length ? <div className={styles.empty} role="status">
                    <span className={styles.mark}><RoomIcon name="room" /></span>
                    <p>{rooms ? 'Create a room or join one with an invitation code.' : 'Loading rooms…'}</p>
                </div>
                : <div className={styles.roomGrid}>{rooms.slice(0, 3).map(room => <Link key={room.token}
                    className={styles.roomCard} to={'/dashboard/rooms/' + encodeURIComponent(room.token)}>
                    <span className={styles.roomCardTop}>
                        <RoomPicture avatar={room.avatar} preset={room.preset} className={styles.roomPicture} />
                        <RoomIcon name="forward" size={16} />
                    </span>
                    <strong>{room.roomName}</strong>
                    <small>{room.memberCount} {room.memberCount === 1 ? 'member' : 'members'}</small>
                </Link>)}</div>}
        </section>

        {announcement && <section aria-labelledby="mobile-latest-announcement">
            <div className={styles.sectionHead}><h2 id="mobile-latest-announcement">Latest announcement</h2></div>
            <Link className={styles.announcement} to={'/dashboard/rooms/' + encodeURIComponent(announcement.roomToken) + '?view=announcements&announcement=' + encodeURIComponent(announcement.id)}>
                <span className={styles.mark}><RoomIcon name="announcement" /></span>
                <span className={styles.rowCopy}><strong>{announcement.title}</strong><small>{announcement.roomName}</small></span>
                <RoomIcon name="forward" size={17} />
            </Link>
        </section>}
    </section>;
}
