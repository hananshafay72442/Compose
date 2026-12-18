import { memo, useEffect, useRef, useState } from 'react';
import ProfileAvatar from '../account/avatars/ProfileAvatar';
import { playCallAudio } from './meetingAudio';
import styles from './Meeting.module.css';

export const CallAudio = memo(function CallAudio({ track, onBlocked }) {
    const player = useRef(null);
    useEffect(() => {
        const element = player.current;
        element.srcObject = new MediaStream([track]);
        const play = () => {
            if (element.paused) playCallAudio(element, onBlocked);
        };
        track.addEventListener('unmute', play);
        document.addEventListener('visibilitychange', play);
        play();
        return () => {
            track.removeEventListener('unmute', play);
            document.removeEventListener('visibilitychange', play);
            element.srcObject = null;
            onBlocked(element, false);
        };
    }, [track, onBlocked]);
    return <audio ref={player} autoPlay />;
});

export const CallVideo = memo(function CallVideo({ track, visible }) {
    const player = useRef(null);
    const [renderedTrack, setRenderedTrack] = useState(null);
    useEffect(() => {
        const element = player.current;
        element.srcObject = new MediaStream([track]);
        const play = () => {
            if (element.paused && track.readyState === 'live') element.play().catch(() => {});
        };
        track.addEventListener('unmute', play);
        document.addEventListener('visibilitychange', play);
        play();
        return () => {
            track.removeEventListener('unmute', play);
            document.removeEventListener('visibilitychange', play);
            element.srcObject = null;
        };
    }, [track]);
    function updateFrames(event) {
        setRenderedTrack(event.currentTarget.videoWidth > 0 ? track : null);
    }
    return <video ref={player} autoPlay muted playsInline className={styles.video}
        data-visible={visible && renderedTrack === track} onPlaying={updateFrames} onLoadedData={updateFrames} onResize={updateFrames} />;
});

export function CallAvatar({ person, speaking }) {
    return <span className={styles.callAvatar} data-speaking={speaking}>
        <ProfileAvatar avatar={person.avatar} name={person.name} className={styles.avatar} />
    </span>;
}
