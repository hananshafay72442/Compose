import { useState } from 'react';
import { Link } from 'react-router';

import styles from './DashboardPage.module.css';
import roomsIllustration from '../../assets/images/empty-state-art.svg';

const announcements = [
    { title: 'Welcome to Compose', detail: 'Your shared space for ideas and teamwork.' },
    { title: 'Bring your team together', detail: 'Create a room and invite your teammates.' },
];

const events = [
    { title: 'No upcoming events', detail: 'Your scheduled room events will appear here.' },
    { title: 'Make time for teamwork', detail: 'Keep track of your team’s next session.' },
];

function Showcase({ title, items, to }) {
    const [index, setIndex] = useState(0);
    const item = items[index];

    function previous() {
        setIndex(current => (current - 1 + items.length) % items.length);
    }

    function next() {
        setIndex(current => (current + 1) % items.length);
    }

    return (
        <section className={styles.showcase} aria-label={title}>
            <h2>{title}</h2>

            <div className={styles.showcaseRow}>
                <button
                    className={styles.arrowButton}
                    type="button"
                    aria-label={`Previous ${title.toLowerCase()} item`}
                    onClick={previous}
                >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="m14 7-5 5 5 5" />
                    </svg>
                </button>

                <Link to={to} className={styles.showcaseLink}>
                    <h3>{item.title}</h3>
                    <p>{item.detail}</p>
                </Link>

                <button
                    className={styles.arrowButton}
                    type="button"
                    aria-label={`Next ${title.toLowerCase()} item`}
                    onClick={next}
                >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="m10 7 5 5-5 5" />
                    </svg>
                </button>
            </div>
        </section>
    );
}

export default function DashboardPage() {
    return (
        <section className={styles.dashboard}>
            <header className={styles.heading}>
                <h1>Your dashboard</h1>
                <p>A little overview of what’s happening in your workspace.</p>
            </header>

            <div className={styles.showcases}>
                <Showcase
                    title="Announcements"
                    items={announcements}
                    to="/dashboard/announcements"
                />

                <Showcase
                    title="Events"
                    items={events}
                    to="/dashboard/events"
                />
            </div>

            <div className={styles.emptyState}>
                <img src={roomsIllustration} alt="" />

                <h2>Your next idea needs a room</h2>
                <p>Create a room or join your team.</p>

                <div className={styles.actions}>
                    <Link className={styles.newButton} to="/dashboard/rooms/new">
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                            <rect x="3" y="3" width="18" height="18" rx="4" />
                            <path d="M12 7v10M7 12h10" />
                        </svg>
                        New
                    </Link>

                    <Link className={styles.joinButton} to="/dashboard/rooms/join">
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M14 4h6v16h-6M3 12h12m-5-5 5 5-5 5" />
                        </svg>
                        Join
                    </Link>
                </div>
            </div>
        </section>
    );
}