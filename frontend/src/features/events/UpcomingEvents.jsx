import { Link } from 'react-router';
import { useEvents } from './useEvents';
import { useAccount } from '../account/AccountContext';
import { formatEventTime } from './eventTime';
import Skeleton from '../../components/Skeleton';
import styles from './Events.module.css';

export default function UpcomingEvents() {
    const { data, error, retry } = useEvents('', false, 3);
    const { settings } = useAccount();
    return <section className={styles.page} aria-label="Upcoming events"><div className={styles.sectionHeading}><h2>Coming up</h2><Link to="/dashboard/events">All events ↗</Link></div>
        {error && <p role="alert" className={styles.error}>{error} <button type="button" onClick={retry}>Retry</button></p>}
        {!data ? !error && <Skeleton kind="messages" /> : !data.events.length ? <div className={styles.empty}><h2>No events on the horizon.</h2><p>Make a little room for your team’s next session.</p><Link to="/dashboard/events">Plan an event →</Link></div> : <div className={styles.list}>{data.events.map(event => <article key={event.id} className={styles.card}><div className={styles.eventBody}><div className={styles.tags}>{event.roomName}</div><h2><Link to={'/dashboard/events?event=' + event.id}>{event.title}</Link></h2><p className={styles.when}>{formatEventTime(event.startsAt, settings?.timezone)} · {event.durationMinutes} min</p></div></article>)}</div>}
    </section>;
}
