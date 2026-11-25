import { useEffect, useState } from "react";
import { apiRequest } from "../../api";
import Announcement from "../announcements/Announcement";
import DeadlinesPanel from "../deadlines/DeadlinesPanel";
import { useAccount } from "../account/AccountContext";
import styles from "./RoomOverview.module.css";
import Skeleton from "../../components/Skeleton";

function format(value, options, zone) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return new Intl.DateTimeFormat(undefined, { ...options, ...(zone ? { timeZone: zone } : {}) }).format(date);
}

export default function RoomOverview({ room, onOpenEvents, onOpenDeadlines, onCreateGroup }) {
    const { settings } = useAccount();
    const zone = settings?.timezone;
    const [events, setEvents] = useState([]);
    const [canCreateEvent, setCanCreateEvent] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const roomToken = room.token;
    const description = room.description?.trim();
    const showDescription = description && description.toLowerCase() !== room.roomName.trim().toLowerCase();
    const [groupName, setGroupName] = useState("");
    const [creatingGroup, setCreatingGroup] = useState(false);
    const [groupError, setGroupError] = useState("");
    const [copyFeedback, setCopyFeedback] = useState(null);
    const canCreateGroup = Boolean(!room.archived && onCreateGroup && (room.role === "owner" || room.role === "admin" || room.settings?.membersCanCreateGroups));
    const inviteUrl = window.location.origin + "/dashboard/rooms/join?token=" + encodeURIComponent(roomToken);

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

    async function copyText(value, label) {
        try {
            await navigator.clipboard.writeText(value);
            setCopyFeedback({ message: `${label} copied.` });
        } catch {
            setCopyFeedback({ message: `Select and copy the ${label.toLowerCase()} below.`, value, label });
        }
    }

    async function createGroup(event) {
        event.preventDefault();
        if (creatingGroup) return;
        const name = groupName.trim();
        if (!name || name.length > 60) {
            setGroupError("Group names must be between 1 and 60 characters."); return;
        }
        setCreatingGroup(true);
        setGroupError("");
        try {
            await onCreateGroup(name);
            setGroupName("");
        } catch (err) {
            setGroupError(err.message || "Could not create the group.");
        } finally {
            setCreatingGroup(false);
        }
    }

    return (
        <div className={styles.overview}>
            <header className={styles.intro}>
                <div className={styles.introTop}>
                    <div className={styles.overviewIdentity}>
                        <h1>{room.roomName}</h1>
                        <button type="button" className={styles.roomCode} title="Copy room code"
                            aria-label={`Copy room code ${roomToken}`} onClick={() => copyText(roomToken, "Room code")}>{roomToken}</button>
                        <button type="button" className={styles.inviteButton}
                            onClick={() => copyText(inviteUrl, "Invite link")}>Copy invite link</button>
                    </div>
                    {canCreateGroup && <form className={styles.newGroup} onSubmit={createGroup} aria-label="Create a new group">
                        <div className={styles.groupFields}>
                            <label htmlFor={`new-group-${room.id}`}>New group</label>
                            <input id={`new-group-${room.id}`} name="groupName" placeholder="e.g. Design" required maxLength={60}
                                value={groupName} disabled={creatingGroup} onChange={event => setGroupName(event.target.value)} />
                            <button type="submit" aria-label="Create group" disabled={creatingGroup || !groupName.trim()}>
                                <span aria-hidden="true">{creatingGroup ? "…" : "+"}</span>
                            </button>
                        </div>
                        {groupError && <p className={styles.groupError} role="alert">{groupError}</p>}
                    </form>}
                </div>
                <h2 className={styles.overviewHeading}>Overview</h2>
                {showDescription && <p className={styles.description}>{description}</p>}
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
                            <h2 id={`upcoming-events-${room.id}`}>Upcoming events</h2>
                            <div className={styles.actionGroup}>
                                <button type="button" className={styles.addButton} disabled={room.archived || loading || !canCreateEvent}
                                    onClick={() => onOpenEvents(true)}>+ Event</button>
                                <button type="button" className={styles.linkButton} onClick={() => onOpenEvents()}>
                                    View all <span aria-hidden="true">→</span>
                                </button>
                            </div>
                        </header>

                        {error && <p className={styles.error} role="alert">{error}</p>}
                        {loading && <Skeleton kind="event-rows" />}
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

                    <DeadlinesPanel key={room.id} roomId={room.id} readOnly={room.archived} compact onViewAll={onOpenDeadlines} />
                </aside>
            </div>
        </div>
    );
}
