import { Link } from 'react-router';
import { RoomIcon } from '../rooms/RoomIdentity';
import styles from './MeetingLobby.module.css';

function LobbyCat() {
    return <svg className={styles.art} viewBox="0 0 320 190" aria-hidden="true" focusable="false">
        <ellipse cx="157" cy="159" rx="102" ry="15" className={styles.shadow} />
        <path d="M73 143c-27-13-34-42-16-62 9-11 22-17 29-30 11-20 49-32 77-25 21 5 31 18 56 19 41 2 64 36 48 64-14 24-40 43-86 43H100Z" className={styles.wash} />
        <g className={styles.spark} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M59 56v14m-7-7h14m184-22v13m-6.5-6.5h13M54 123v10m-5-5h10" />
            <circle cx="263" cy="120" r="3" />
            <circle cx="78" cy="34" r="2" />
        </g>
        <g className={styles.callBubble}>
            <rect x="215" y="62" width="57" height="42" rx="14" className={styles.bubble} />
            <path d="m230 101-6 10 14-7" className={styles.bubble} />
            <path d="M231 78a2.5 2.5 0 0 1 2.5-2.5H245a2.5 2.5 0 0 1 2.5 2.5v10a2.5 2.5 0 0 1-2.5 2.5h-11.5A2.5 2.5 0 0 1 231 88Zm16.5 2 7-4v14l-7-4"
                fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinejoin="round" />
        </g>
        <g className={styles.cat}>
            <path d="M132 137c-14 5-24 14-25 25 27 15 79 15 107 0-1-11-11-20-25-25Z" className={styles.body} />
            <path d="M113 99 110 55q1-11 11-5l24 16c9-3 21-3 31 0l23-16q10-6 11 5l-3 46c0 28-18 49-47 49-28 0-47-21-47-51Z" className={styles.fur} />
            <path d="m117 59 21 14-17 12Zm86 0-21 14 17 12Z" className={styles.ear} />
            <path d="M125 77a39 39 0 0 1 70 0" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round" />
            <rect x="105" y="84" width="15" height="32" rx="7.5" className={styles.headset} />
            <rect x="200" y="84" width="15" height="32" rx="7.5" className={styles.headset} />
            <g className={styles.eyes}>
                <ellipse cx="143" cy="100" rx="4" ry="5.5" />
                <ellipse cx="177" cy="100" rx="4" ry="5.5" />
            </g>
            <path d="M153 110q7-4 14 0l-7 6Z" className={styles.ear} />
            <path d="M151 120q5 2 9-4 4 6 9 4m-42-9-9-2m9 8-9 2m75-8 9-2m-9 8 9 2"
                fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            <path d="M208 109v9q0 12-23 12" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            <rect x="181" y="127" width="10" height="6" rx="3" className={styles.headset} />
        </g>
    </svg>;
}

export default function MeetingLobby({ room, meeting, meetingUrl, backLabel = 'Back to room tools', joinUrl, onStart, starting, error }) {
    const active = meeting?.active;
    return <section className={styles.lobby} aria-labelledby="meeting-title">
        <div className={styles.panel}>
            <div className={styles.stage}><LobbyCat /></div>
            <div className={styles.content}>
                {active && <p className={styles.live}>Meeting in progress</p>}
                <h1 id="meeting-title">{room.roomName}</h1>
                <p className={styles.description}>{active ? 'Join the room meeting when you’re ready.' :
                    meeting?.canStart ? 'Start a meeting for everyone in this room.' :
                        'You can join as soon as a room admin starts a meeting.'}</p>
                {(active || meeting?.canStart) && <p className={styles.deviceNote}>
                    <RoomIcon name="meeting" size={16} /> Camera and mic are off when you join.
                </p>}
                {error && <p className={styles.error} role="alert">{error}</p>}
                <div className={styles.actions}>
                    {active ? <Link className={styles.primary} to={joinUrl(active.id)}>Join meeting</Link> :
                        meeting?.canStart && <button className={styles.primary} type="button" disabled={starting} onClick={onStart}>
                            {starting ? 'Starting…' : 'Start meeting'}
                        </button>}
                    <Link className={styles.back} to={meetingUrl}>{backLabel}</Link>
                </div>
            </div>
        </div>
    </section>;
}
