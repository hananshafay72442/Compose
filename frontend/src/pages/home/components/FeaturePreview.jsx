import { LandingIcon } from './LandingArt';
import styles from './FeaturePreview.module.css';

function Rooms() {
    return <div className={styles.rooms}>
        <div className={`${styles.room} ${styles.roomBack}`}>
            <span className={styles.icon}><LandingIcon name="room" /></span>
            <strong>Study Group</strong>
        </div>
        <div className={`${styles.room} ${styles.roomFront}`}>
            <span className={styles.icon}><LandingIcon name="room" /></span>
            <div><strong>Design Studio</strong><small>Project room</small></div>
            <div className={styles.members}><span>A</span><span>S</span><span data-preview-end>M</span></div>
        </div>
    </div>;
}

function Chat() {
    return <div className={styles.chat}>
        <div className={styles.message}>
            <span className={styles.avatar}>A</span>
            <div><strong>Amina</strong><p>Can we review the new layout?</p></div>
        </div>
        <div className={styles.replySlot}>
            <div className={styles.typing}><i /><i /><i /></div>
            <div className={`${styles.message} ${styles.reply}`}>
                <span className={styles.avatar}>S</span>
                <div><strong>Sam</strong><p>I left a note at 02:14.</p></div>
                <span className={styles.sent} data-preview-end><LandingIcon name="check" /></span>
            </div>
        </div>
    </div>;
}

function Board() {
    return <div className={styles.board}>
        <div className={`${styles.wire} ${styles.wireFirst}`}><span /></div>
        <div className={`${styles.wire} ${styles.wireSecond}`}><span /></div>
        <span className={`${styles.sticky} ${styles.idea}`}>Ideas</span>
        <span className={`${styles.sticky} ${styles.reference}`}>References</span>
        <span className={`${styles.sticky} ${styles.next}`}>Next steps</span>
        <svg className={styles.cursor} data-preview-end viewBox="0 0 24 24">
            <path d="M4 2l15 12-7 1-3 6z" fill="currentColor" stroke="var(--surface)" strokeWidth="1.5" strokeLinejoin="round" />
        </svg>
    </div>;
}

function Video() {
    return <div className={styles.player}>
        <div className={styles.frame}>
            <svg className={styles.frameArt} viewBox="0 0 220 96" preserveAspectRatio="xMidYMid slice" fill="none">
                <circle cx="153" cy="40" r="44" fill="var(--paper-soft)" />
                <circle cx="153" cy="40" r="30" fill="var(--paper)" />
                <path d="M0 74L68 28l74 48 33-20 45 32v8H0z" fill="var(--accent-strong)" opacity=".32" />
                <path d="M0 90l61-25 37 11 42-34 80 42v12H0z" fill="var(--accent-strong)" opacity=".68" />
            </svg>
            <div className={styles.videoNote} data-preview-end><LandingIcon name="chat" /><div><strong>02:14</strong><small>Hold this shot.</small></div></div>
        </div>
        <div className={styles.timeline}>
            <div className={styles.timelineTrack}><span className={styles.timelineFill} /></div>
            <div className={styles.playhead}><i /></div>
        </div>
    </div>;
}

const week = [['Mon', 16], ['Tue', 17], ['Wed', 18], ['Thu', 19], ['Fri', 20]];

function Calendar() {
    return <div className={styles.calendar}>
        <div className={styles.week}>
            {week.map(([day, date]) => (
                <div key={date}><small>{day}</small><span>{date === 18 && <i />}{date}</span></div>
            ))}
        </div>
        <div className={styles.calendarEvent}>
            <span className={styles.icon}><LandingIcon name="calendar" /></span>
            <div><strong>Brief due</strong><small>Wednesday · 4:00 PM</small></div>
            <span className={styles.reminder} data-preview-end>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M18 8a6 6 0 0 0-12 0c0 5-2 6-2 8h16c0-2-2-3-2-8M10 20h4" />
                </svg>
            </span>
        </div>
    </div>;
}

const previews = { room: Rooms, chat: Chat, board: Board, video: Video, calendar: Calendar };

export default function FeaturePreview({ type, title, replay }) {
    const Artwork = previews[type];

    return <div className={styles.preview} data-preview data-preview-type={type}>
        <div aria-hidden="true"><Artwork /></div>
        <button className={styles.play} type="button" aria-label={`Play ${title} preview`}
            onClick={event => replay.current?.(event.currentTarget.parentElement)}>
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m10 8 6 4-6 4zM5 9a8 8 0 1 0 3-4M5 4v5h5" />
            </svg>
        </button>
    </div>;
}
