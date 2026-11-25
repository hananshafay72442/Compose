import { useEffect, useState } from "react";
import { api } from "../../api";
import Announcement from "../announcements/Announcement";
import { useAccount } from "../account/AccountContext";
import styles from "./RoomOverview.module.css";
import Skeleton from "../../components/Skeleton";

function format(value, options, zone) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return new Intl.DateTimeFormat(undefined, { ...options, ...(zone ? { timeZone: zone } : {}) }).format(date);
}

export default function RoomOverview({ room, onOpenDeadlines, onOpenConversations, onNewGroup }) {
    const { settings } = useAccount();
    const zone = settings?.timezone;
    const [events, setEvents] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const roomToken = room.token;
    const description = room.description?.trim();
    const showDescription = description && description.toLowerCase() !== room.roomName.trim().toLowerCase();
    const [copyFeedback, setCopyFeedback] = useState(null);
    const inviteCode = room.inviteCode || roomToken;
    const inviteUrl = window.location.origin + "/dashboard/rooms/join?token=" + encodeURIComponent(inviteCode);

    useEffect(() => {
        let active = true;
        async function loadEvents() {
            try {
                const params = new URLSearchParams({ roomToken, limit: "5" });
                const data = await api(`/events/schedule?${params}`);
                if (!Array.isArray(data.items)) throw new Error("Could not read deadlines.");
                if (active) {
                    setEvents(data.items);
                    setError("");
                }
            } catch (err) {
                if (active) setError(err.message || "Could not load deadlines.");
            } finally {
                if (active) setLoading(false);
            }
        }
        loadEvents();
        return () => { active = false; };
    }, [roomToken]);

    async function copyText(value, label) {
        try {
            await navigator.clipboard.writeText(value);
            setCopyFeedback({ message: `${label} copied.` });
        } catch {
            setCopyFeedback({ message: `Select and copy the ${label.toLowerCase()} below.`, value, label });
        }
    }

    return (
        <div className={styles.overview}>
            <header className={styles.intro}>
                <div className={styles.introTop}>
                    <div className={styles.overviewIdentity}>
                        <h1>{room.roomName}</h1>
                        <button type="button" className={styles.roomCode} title="Copy room code"
                            aria-label={`Copy room code ${inviteCode}`} onClick={() => copyText(inviteCode, "Room code")}>{inviteCode}</button>
                        <button type="button" className={styles.inviteButton}
                            onClick={() => copyText(inviteUrl, "Invite link")}>Copy invite link</button>
                    </div>
                    {onNewGroup && <button type="button" className={styles.inviteButton} onClick={onNewGroup}>New group</button>}
                </div>
                {showDescription && <p className={styles.description}>{description}</p>}
                {onOpenConversations && <button type="button" className={styles.conversationsButton} onClick={onOpenConversations}>Open conversations</button>}
                {room.settings?.allowJoining === false && <p className={styles.joiningNote}>New members cannot join right now.</p>}
                {copyFeedback && <div className={styles.copyFeedback}>
                    <p role="status">{copyFeedback.message}</p>
                    {copyFeedback.value && <input key={copyFeedback.label} className={styles.manualCopy} aria-label={copyFeedback.label}
                        value={copyFeedback.value} readOnly autoFocus onFocus={event => event.currentTarget.select()} />}
                </div>}
            </header>

            <div className={styles.columns}>
                <Announcement key={room.id} roomId={room.id} readOnly={room.archived} />

                <aside className={styles.side} aria-label="Upcoming work">
                    <section aria-labelledby={`upcoming-events-${room.id}`}>
                        <header className={styles.sectionHeading}>
                            <h2 id={`upcoming-events-${room.id}`}>Deadlines</h2>
                            <div className={styles.actionGroup}>
                                <button type="button" className={styles.linkButton} onClick={onOpenDeadlines}>
                                    View all <span aria-hidden="true">→</span>
                                </button>
                            </div>
                        </header>

                        {error && <p className={styles.error} role="alert">{error}</p>}
                        {loading && <Skeleton kind="event-rows" />}
                        {!loading && !error && events.length === 0 && (
                            <p className={styles.empty}>No upcoming events or open deadlines.</p>
                        )}

                        {events.length > 0 && (
                            <ul className={styles.eventList}>
                                {events.map(event => (
                                    <li key={event.kind + '-' + event.id}>
                                        <button type="button" className={styles.eventRow} onClick={onOpenDeadlines}>
                                            <span className={styles.dateTile} aria-hidden="true">
                                                <strong>{format(event.at, { day: "numeric" }, zone)}</strong>
                                                <span>{format(event.at, { month: "short" }, zone)}</span>
                                            </span>
                                            <span className={styles.eventInfo}>
                                                <strong>{event.title}</strong>
                                                <small>{event.kind === 'deadline' ? (event.overdue ? 'Overdue deadline' : 'Deadline') : 'Event'}</small>
                                                <time dateTime={event.at}>
                                                    {format(event.at, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }, zone)}
                                                </time>
                                            </span>
                                            <span className={styles.rowArrow} aria-hidden="true">↗</span>
                                        </button>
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
