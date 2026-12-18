import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import MobileWelcomeArt from './MobileWelcomeArt';
import { welcomeScene } from './welcomeScene';
import MobileRoomActions from '../../features/rooms/MobileRoomActions';
import { RoomIcon } from '../../features/rooms/RoomIdentity';
import styles from './MobileDashboard.module.css';

export default function MobileDashboard({ data, error, zone, firstName, retry, children }) {
    const [now, setNow] = useState(Date.now);
    useEffect(() => {
        let timer;
        function tick() {
            clearTimeout(timer);
            if (document.hidden) return;
            const current = Date.now();
            setNow(current);
            timer = setTimeout(tick, 60_000 - current % 60_000);
        }
        timer = setTimeout(tick, 0);
        document.addEventListener('visibilitychange', tick);
        return () => {
            clearTimeout(timer);
            document.removeEventListener('visibilitychange', tick);
        };
    }, []);

    const { period, alternate } = welcomeScene(now, zone);
    const today = new Intl.DateTimeFormat('en', {
        weekday: 'long', day: 'numeric', month: 'short', timeZone: zone,
    }).format(now);
    const announcement = data?.announcements?.[0];

    return <section className={styles.page} aria-label="Dashboard">
        <header className={styles.welcome}>
            <div className={styles.welcomeMain} data-period={period}>
                <div className={styles.welcomeCopy}>
                    <h1>Hello, <bdi>{firstName}</bdi></h1>
                    <p>{today}</p>
                </div>
                <MobileWelcomeArt className={styles.welcomeArt} period={period} alternate={alternate} />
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
