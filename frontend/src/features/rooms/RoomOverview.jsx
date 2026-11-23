import { useEffect, useState } from "react";
import { apiRequest } from "../../api";
import Announcement from "../announcements/Announcement";
import { useAccount } from "../account/AccountContext";
import styles from "./RoomOverview.module.css";

function format(value, options, zone) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return new Intl.DateTimeFormat(undefined, { ...options, ...(zone ? { timeZone: zone } : {}) }).format(date);
}

// Optional deadlines: [{ id, roomId, title, dueAt, status }].
// Supply real task data from your Tasks module when it is connected.
export default function RoomOverview({ room, onOpenEvents, deadlines = [], onOpenDeadline }) {
    const { settings } = useAccount();
    const zone = settings?.timezone;
    const [events, setEvents] = useState([]);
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
                if (active) { setEvents(data.events); setError(""); }
            } catch (err) {
                if (active) setError(err.message || "Could not load events.");
            } finally {
                if (active) setLoading(false);
            }
        }
        loadEvents();
        return () => { active = false; };
    }, [roomToken]);

    const upcomingDeadlines = deadlines
        .filter(item => item.dueAt && Number.isFinite(Date.parse(item.dueAt))
            && (item.roomId === undefined || item.roomId === room.id)
            && !item.completed && item.status !== "completed")
        .slice()
        .sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt))
        .slice(0, 5);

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
                            <button type="button" className={styles.linkButton} onClick={onOpenEvents}>
                                View all <span aria-hidden="true">→</span>
                            </button>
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
                                        <button type="button" className={styles.eventRow} onClick={onOpenEvents}>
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

                    <section aria-labelledby={`deadlines-${room.id}`}>
                        <header className={styles.sectionHeading}>
                            <h2 id={`deadlines-${room.id}`}>Deadlines</h2>
                        </header>
                        {upcomingDeadlines.length === 0 ? (
                            <p className={styles.empty}>No deadlines added.</p>
                        ) : (
                            <ul className={styles.deadlineList}>
                                {upcomingDeadlines.map(item => (
                                    <li key={item.id} className={styles.deadlineRow}>
                                        <span className={styles.deadlineCircle} aria-hidden="true" />
                                        {onOpenDeadline ? (
                                            <button type="button" className={styles.deadlineTitle}
                                                onClick={() => onOpenDeadline(item)}>{item.title}</button>
                                        ) : <strong className={styles.deadlineTitle}>{item.title}</strong>}
                                        <time dateTime={item.dueAt}>
                                            {format(item.dueAt, { day: "numeric", month: "short" }, zone)}
                                        </time>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>
                </aside>
            </div>
        </div>
    );
}
