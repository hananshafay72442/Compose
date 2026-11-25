import { useState } from "react";
import Announcement from "../announcements/Announcement";
import DeadlinesPanel from "../deadlines/DeadlinesPanel";
import styles from "./RoomOverview.module.css";
export default function RoomOverview({ room, onOpenDeadlines, onOpenConversations, onNewGroup }) {
    const roomToken = room.token;
    const description = room.description?.trim();
    const showDescription = description && description.toLowerCase() !== room.roomName.trim().toLowerCase();
    const [copyFeedback, setCopyFeedback] = useState(null);
    const inviteCode = room.inviteCode || roomToken;
    const inviteUrl = window.location.origin + "/dashboard/rooms/join?token=" + encodeURIComponent(inviteCode);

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
                    <DeadlinesPanel key={room.id} roomId={room.id} compact readOnly={room.archived} onViewAll={onOpenDeadlines} />
                </aside>
            </div>
        </div>
    );
}
