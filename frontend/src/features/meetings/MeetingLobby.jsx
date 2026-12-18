import { Link } from 'react-router';
import { RoomIcon } from '../rooms/RoomIdentity';
import { useAccount } from '../account/AccountContext';
import ProfileAvatar from '../account/avatars/ProfileAvatar';
import { ControlIcon } from './MeetingControls';
import styles from './MeetingLobby.module.css';

function CameraPreview() {
    const { user } = useAccount();
    return <div className={styles.stage}>
        <svg className={styles.landscape} viewBox="0 0 800 500" preserveAspectRatio="none" aria-hidden="true">
            <path fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" opacity=".55"
                d="M32 43h.1M77 72h.1M117 58h.1M148 133h.1M101 189h.1M38 156h.1M209 91h.1M301 37h.1M356 74h.1M482 98h.1M529 44h.1M590 137h.1M677 65h.1M685 174h.1M746 117h.1M772 46h.1M578 223h.1M249 187h.1" />
            <g fill="currentColor">
                <path opacity=".27" d="M0 310 80 294 124 301 192 285 241 300 316 304 345 312 410 296 480 307 531 301 582 310 713 283 800 308V500H0Z" />
                <path opacity=".48" d="M0 326 98 309 138 315 171 303 228 312 251 310 359 332 476 313 525 316 599 301 643 303 684 291 717 285 762 296 800 297V500H0Z" />
                <path opacity=".58" d="M0 306 39 299 77 280 106 284 158 300 182 305 202 303 246 321 294 328 359 345 435 354 550 334 618 340 719 318 800 303V500H0Z" />
                <path opacity=".64" d="M0 340 62 347 121 342 231 362 280 361 376 377 504 357 548 355 608 342 633 343 704 326 751 321 800 309V500H0Z" />
                <path d="M0 343 57 364 98 371 124 380 171 376 215 384 270 387 381 410 474 393 516 376 574 369 614 358 689 357 712 351 747 356 800 333V500H0Z" />
            </g>
        </svg>
        <div className={styles.identity}>
            <ProfileAvatar name={user?.name} avatar={user?.avatar} />
            <strong>You</strong>
        </div>
        <div className={styles.devices} role="group" aria-label="Camera and mic are off when you join">
            <span><ControlIcon kind="microphone" off />Mic off</span>
            <span><ControlIcon kind="camera" off />Camera off</span>
        </div>
    </div>;
}

function InMeeting({ members, participantIds }) {
    const people = members.filter(member => participantIds.includes(member.id));
    return <p className={styles.live} role="status">
        {people.length > 0 && <span className={styles.faces} aria-hidden="true">
            {people.slice(0, 3).map(person => <ProfileAvatar key={person.id} name={person.name} avatar={person.avatar} />)}
        </span>}
        {people.length ? `${people.length} ${people.length === 1 ? 'person' : 'people'} in the meeting` : 'Meeting in progress'}
    </p>;
}

export default function MeetingLobby({ room, meeting, members = [], meetingUrl, backLabel = 'Back to room tools', joinUrl, onStart, starting, error }) {
    const active = meeting?.active;
    const title = active || meeting?.canStart ? 'Ready to meet?' : 'No active meeting';
    return <section className={styles.lobby} aria-labelledby="meeting-title">
        <div className={styles.panel}>
            <CameraPreview />
            <div className={styles.content}>
                <h1 id="meeting-title">{title}</h1>
                {active ? <InMeeting members={members} participantIds={active.participantIds ?? []} /> :
                    <p className={styles.description}>{room.archived ? 'This room is archived.' :
                        meeting?.canStart ? <>Starting a meeting will notify members of <bdi>{room.roomName}</bdi>.</> :
                            'You can join as soon as a room admin starts a meeting.'}</p>}
                {error && !active && <p className={styles.error} role="alert">{error}</p>}
                <div className={styles.actions}>
                    {active ? <Link className={styles.primary} to={joinUrl(active.id)}>
                        <RoomIcon name="meeting" size={24} />Join meeting
                    </Link> : meeting?.canStart && <button className={styles.primary} type="button" disabled={starting} onClick={onStart}>
                        <RoomIcon name="meeting" size={24} />{starting ? 'Starting…' : 'Start meeting'}
                    </button>}
                    <Link className={styles.back} to={meetingUrl}><RoomIcon name="back" size={19} />{backLabel}</Link>
                </div>
            </div>
        </div>
    </section>;
}
