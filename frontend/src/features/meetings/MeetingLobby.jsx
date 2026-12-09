import { Link } from 'react-router';
import { RoomIcon } from '../rooms/RoomIdentity';
import { useAccount } from '../account/AccountContext';
import ProfileAvatar from '../account/avatars/ProfileAvatar';
import styles from './MeetingLobby.module.css';

function MeetingIllustration() {
    return <svg className={styles.art} viewBox="0 0 344 216" aria-hidden="true" focusable="false">
        <rect x="28" y="17" width="286" height="178" rx="38" className={styles.guide} />
        <path d="M17 165h24m-14 9h14M291 31h26m-12 9h12" className={styles.detail} />
        <rect x="63" y="44" width="230" height="143" rx="17" className={styles.shadow} />
        <rect x="53" y="34" width="230" height="143" rx="17" className={styles.frame} />
        <path d="M53 58h230" className={styles.detail} />
        <circle cx="66" cy="46" r="2.2" className={styles.accent} />
        <circle cx="74" cy="46" r="2.2" className={styles.dot} />
        <circle cx="82" cy="46" r="2.2" className={styles.dot} />
        <path d="M238 46h32" className={styles.detail} />
        <rect x="64" y="68" width="121" height="74" rx="9" className={styles.mainTile} />
        <rect x="192" y="68" width="80" height="35" rx="7" className={styles.tile} />
        <rect x="192" y="108" width="80" height="34" rx="7" className={styles.tile} />
        <circle cx="124.5" cy="105" r="23" className={styles.portraitDisc} />
        <g className={styles.portrait}>
            <circle cx="124.5" cy="98" r="7.25" />
            <path d="M111 118a13.5 13.5 0 0 1 27 0Z" />
            <circle cx="232" cy="82" r="4" />
            <path d="M224 95a8 8 0 0 1 16 0Z" />
            <circle cx="232" cy="121" r="4" />
            <path d="M224 134a8 8 0 0 1 16 0Z" />
        </g>
        <g className={styles.control}>
            <circle cx="142" cy="159" r="9" />
            <circle cx="168" cy="159" r="9" />
            <circle cx="194" cy="159" r="9" />
        </g>
        <path className={styles.controlDetail} d="M140 157v2a2 2 0 0 0 4 0v-2a2 2 0 0 0-4 0Zm-1 3a3 3 0 0 0 6 0m-3 3v1" />
        <path className={styles.controlDetail} d="M164 156h8v5h-8zM168 161v2m-2 0h4m20-3v-1a6 6 0 0 1 8 0v1m-8 0h2m4 0h2" />
        <rect x="256" y="135" width="67" height="54" rx="13" className={styles.shadow} />
        <rect x="250" y="128" width="67" height="54" rx="13" className={styles.cameraTile} />
        <path d="M272 147h12a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3h-12a3 3 0 0 1-3-3v-10a3 3 0 0 1 3-3Zm15 5 8-4v14l-8-4"
            className={styles.camera} />
    </svg>;
}

export default function MeetingLobby({ room, meeting, meetingUrl, backLabel = 'Back to room tools', joinUrl, onStart, starting, error }) {
    const active = meeting?.active;
    const { user } = useAccount();
    return <section className={styles.lobby} aria-labelledby="meeting-title">
        <header className={styles.desktopHeading}><h2>Meet</h2><p>Start or join a live room discussion.</p></header>
        <div className={styles.panel}>
            <div className={styles.stage}><MeetingIllustration />
                <div className={styles.desktopPreview}><h2>Ready to meet?</h2><div className={styles.cameraOff}>
                    <ProfileAvatar name={user?.name || ''} avatar={user?.avatar}/><strong>Your preview</strong><small>Camera off</small>
                </div><div className={styles.deviceStatus}><span>Microphone off</span><span>Camera off</span></div></div>
            </div>
            <div className={styles.content}>
                {active ? <p className={styles.live}>Meeting in progress</p> : <p className={styles.inactive}>No active meeting</p>}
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
                    <Link className={styles.back} to={meetingUrl}>
                        <RoomIcon name="back" size={16} /> {backLabel}
                    </Link>
                </div>
            </div>
        </div>
    </section>;
}
