import { useEffect, useRef, useState } from 'react';
import { CallAvatar, CallVideo } from './MeetingMedia';
import { ControlIcon } from './MeetingControls';
import { ParticipantLoadingTile } from './MeetingLoading';
import styles from './Meeting.module.css';

export function PinParticipant({ person, pinned, onPin }) {
    const label = `${pinned ? 'Unpin' : 'Pin'} ${person.name}`;
    return <button type="button" className={styles.tileButton} data-pin-button aria-pressed={pinned}
        aria-label={label} title={label} onClick={() => onPin(person.id)}>
        <ControlIcon kind={pinned ? 'unpin' : 'pin'} />
    </button>;
}

function videoTrack(meeting, person) {
    return person.id === meeting.self ? meeting.localMedia.video : meeting.streams[person.id]?.getVideoTracks()[0];
}

function ParticipantTile({ person, meeting, speaking, pinned, onPin, onFullscreen }) {
    const mine = person.id === meeting.self;
    const video = videoTrack(meeting, person);
    const micOn = mine ? meeting.status.microphone : person.microphone;
    const state = meeting.peerStates[person.id];
    const fullscreenLabel = 'Full screen for ' + person.name;
    const unavailable = state === 'failed' || state === 'disconnected';
    const reconnecting = person.reconnecting || state === 'disconnected';

    return <article className={styles.tile} data-person={person.id} data-sharing={person.sharing} data-speaking={speaking}>
        {video && <CallVideo track={video} visible={!unavailable && (mine || person.camera || person.sharing)} />}
        <CallAvatar person={person} speaking={speaking} />
        {(unavailable || reconnecting) && <span className={styles.tileStatus} role="status">
            {reconnecting ? 'Reconnecting…' : 'Media unavailable'}
        </span>}
        <div className={styles.tileIndicators}>
            {person.hand && <span className={styles.handBadge} title="Hand raised" aria-label="Hand raised"><ControlIcon kind="hand" /></span>}
            {!micOn ? <span title="Muted" aria-label="Muted"><ControlIcon kind="microphone" off /></span> :
                speaking && <span className={styles.voiceBadge} title="Speaking" aria-label="Speaking"><ControlIcon kind="speaking" /></span>}
        </div>
        <div className={styles.tileActions}>
            <PinParticipant person={person} pinned={pinned} onPin={onPin} />
            {(person.sharing || pinned) && <button type="button" className={styles.tileButton} title={fullscreenLabel}
                aria-label={fullscreenLabel} onClick={() => onFullscreen(person.id)}>
                <ControlIcon kind="expand" />
            </button>}
        </div>
        <div className={styles.tileLabel}>
            <span>{mine ? 'You' : person.name}</span>
            {person.sharing && <span title="Sharing screen" aria-label="Sharing screen"><ControlIcon kind="sharing" /></span>}
        </div>
    </article>;
}

export default function MeetingStage({ meeting, people, mainPerson, pinnedId, onPin, microphones, speaking, toolOpen, children }) {
    const dialog = useRef(null);
    const fullscreenView = useRef(null);
    const [fullscreenId, setFullscreenId] = useState(null);
    const fullscreenPerson = people.find(person => person.id === fullscreenId && (person.sharing || pinnedId === person.id));
    const fullscreenTrack = fullscreenPerson && videoTrack(meeting, fullscreenPerson);
    const focused = Boolean(mainPerson || toolOpen);
    const otherPeople = people.filter(person => person !== mainPerson);

    useEffect(() => {
        const screen = fullscreenView.current;
        const modal = dialog.current;
        let wasFullscreen = false;
        function syncFullscreen() {
            if (document.fullscreenElement === screen) {
                if (!modal.open) document.exitFullscreen().catch(() => {});
                else wasFullscreen = true;
            } else if (wasFullscreen) {
                wasFullscreen = false;
                modal.close();
            }
        }
        document.addEventListener('fullscreenchange', syncFullscreen);
        return () => document.removeEventListener('fullscreenchange', syncFullscreen);
    }, []);

    useEffect(() => {
        if (!fullscreenPerson && dialog.current.open) dialog.current.close();
    }, [fullscreenPerson]);

    function openFullscreen(id) {
        setFullscreenId(id);
        dialog.current.showModal();
        fullscreenView.current.requestFullscreen?.().catch(() => {});
    }

    function closeFullscreen() {
        setFullscreenId(null);
        if (document.fullscreenElement === fullscreenView.current) document.exitFullscreen().catch(() => {});
    }

    function tile(person) {
        return <ParticipantTile key={person.id} person={person} meeting={meeting} pinned={pinnedId === person.id}
            speaking={speaking.has(person.id) && speaking.get(person.id) === microphones.get(person.id)}
            onPin={onPin} onFullscreen={openFullscreen} />;
    }

    return <div className={styles.stage}>
        <div className={styles.stageLayout} data-tool={toolOpen} data-focused={focused} data-strip={focused && otherPeople.length > 0}>
            <div className={styles.stageMain} hidden={!focused}>
                {mainPerson && tile(mainPerson)}
                {children}
            </div>
            {(!focused || otherPeople.length > 0) && <div className={focused ? styles.participantStrip : styles.tiles}
                data-count={otherPeople.length} aria-label="Call participants">
                {!otherPeople.length && <ParticipantLoadingTile />}
                {otherPeople.map(tile)}
            </div>}
        </div>
        <dialog ref={dialog} className={styles.screenDialog} onClose={closeFullscreen}
            aria-label={fullscreenPerson?.name ?? 'Full screen'}>
            <div ref={fullscreenView} className={styles.fullscreenView}>
                {fullscreenTrack && (fullscreenPerson.sharing || fullscreenPerson.camera)
                    ? <CallVideo track={fullscreenTrack} visible />
                    : fullscreenPerson && <CallAvatar person={fullscreenPerson} />}
                <header className={styles.fullscreenHeader}>
                    <span>{fullscreenPerson?.name}{fullscreenPerson?.sharing && ' is sharing a screen'}</span>
                    <button type="button" className={styles.tileButton} onClick={() => dialog.current.close()} aria-label="Exit full screen"
                        title="Exit full screen"><ControlIcon kind="collapse" /></button>
                </header>
            </div>
        </dialog>
    </div>;
}
