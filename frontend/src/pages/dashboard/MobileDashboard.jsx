import { Link } from 'react-router';
import MobileWelcomeArt from './MobileWelcomeArt';
import MobileRoomActions from '../../features/rooms/MobileRoomActions';
import { RoomIcon } from '../../features/rooms/RoomIdentity';
import styles from './MobileDashboard.module.css';

export default function MobileDashboard({ data, error, zone, firstName, retry, children }) {
    const today = new Intl.DateTimeFormat('en', {
        weekday: 'long', day: 'numeric', month: 'long', timeZone: zone,
    }).format(data?.asOf ? new Date(data.asOf) : new Date());
    const announcement = data?.announcements?.[0];

    return <section className={styles.page} aria-label="Dashboard">
        <header className={styles.welcome}>
            <div className={styles.welcomeMain}>
                <div className={styles.welcomeCopy}>
                    <p>{today}</p>
                    <h1>Welcome back, <span>{firstName}.</span></h1>
                </div>
                <MobileWelcomeArt className={styles.welcomeArt} />
            </div>
            <MobileRoomActions className={styles.welcomeActions} />
        </header>

        {error && <p className={styles.feedback} role="alert">{error} <button type="button" onClick={retry}>Retry</button></p>}
        <div data-tour="dashboard-updates">{children}</div>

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
