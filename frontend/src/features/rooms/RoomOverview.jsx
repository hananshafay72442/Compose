import { useEffect, useState } from "react";
import { apiRequest } from "../../api";
import Announcement from "../announcements/Announcement";
import DeadlinesPanel from "../deadlines/DeadlinesPanel";
import { useAccount } from "../account/AccountContext";
import styles from "./RoomOverview.module.css";

function format(value, options, zone) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return new Intl.DateTimeFormat(undefined, { ...options, ...(zone ? { timeZone: zone } : {}) }).format(date);
}

export default function RoomOverview({ room, onOpenEvents, onOpenDeadlines }) {
    const { settings } = useAccount();
    const zone = settings?.timezone;
    const [events, setEvents] = useState([]);
    const [canCreateEvent, setCanCreateEvent] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const roomToken = room.token;

    useEffect(() => {
        let active = true;
        async function loadEvents() {
            try {
                const params = new URLSearchParams({ roomToken, past: "false", limit: "3" });
                const response = await apiRequest(`/events?${params}`);
                const data = await response.json();
                if (!Array.isArray(data.events)) throw new Error("Could not read events.");
                if (active) {
                    setEvents(data.events);
                    setCanCreateEvent(Boolean(data.rooms?.some(item => item.token === roomToken && item.canCreate)));
                    setError("");
                }
            } catch (err) {
                if (active) setError(err.message || "Could not load events.");
            } finally {
                if (active) setLoading(false);
            }
        }
        loadEvents();
        return () => { active = false; };
    }, [roomToken]);

    return (
        <div className={styles.overview}>
            <header className={styles.intro}>
                <h1>Overview</h1>
                <p>Your room at a glance</p>
            </header>

            <div className={styles.columns}>
                <Announcement key={room.id} roomId={room.id} />

                <aside className={styles.side} aria-label="Upcoming work">
                    <section aria-labelledby={`upcoming-events-${room.id}`}>
                        <header className={styles.sectionHeading}>
                            <h2 id={`upcoming-events-${room.id}`}>Upcoming events</h2>
                            <div className={styles.actionGroup}>
                                <button type="button" className={styles.addButton} disabled={loading || !canCreateEvent}
                                    onClick={() => onOpenEvents(true)}>+ Event</button>
                                <button type="button" className={styles.linkButton} onClick={() => onOpenEvents()}>
                                    View all <span aria-hidden="true">→</span>
                                </button>
                            </div>
                        </header>

                        {error && <p className={styles.error} role="alert">{error}</p>}
                        {loading && <p className={styles.empty} role="status">Loading events…</p>}
                        {!loading && !error && events.length === 0 && (
                            <p className={styles.empty}>No upcoming events.</p>
                        )}

                        {events.length > 0 && (
                            <ul className={styles.eventList}>
                                {events.map(event => (
                                    <li key={event.id}>
                                        <button type="button" className={styles.eventRow} onClick={() => onOpenEvents()}>
                                            <span className={styles.dateTile} aria-hidden="true">
                                                <strong>{format(event.startsAt, { day: "numeric" }, zone)}</strong>
                                                <span>{format(event.startsAt, { month: "short" }, zone)}</span>
                                            </span>
                                            <span className={styles.eventInfo}>
                                                <strong>{event.title}</strong>
                                                <time dateTime={event.startsAt}>
                                                    {format(event.startsAt, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }, zone)}
                                                </time>
                                            </span>
                                            <span className={styles.rowArrow} aria-hidden="true">↗</span>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>

                    <DeadlinesPanel key={room.id} roomId={room.id} compact onViewAll={onOpenDeadlines} />
                </aside>
            </div>
        </div>
    );
}
