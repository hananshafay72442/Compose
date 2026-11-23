import styles from './LandingArt.module.css';

const paths = {
    room: 'M3 6a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10H3zM3 10h18',
    chat: 'M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l1.5-3.5A8.5 8.5 0 1 1 21 11.5ZM8 12h8m-8 3h4',
    board: 'M4 4h16v16H4zM8 8h4v4H8zm4 4 4 4m0-5v5h-5',
    video: 'M3 6h18v12H3zM10 9l5 3-5 3z',
    calendar: 'M4 6h16v14H4zM4 10h16M8 4v4m8-4v4m-8 7 2 2 5-5',
    down: 'M12 4v15m-5-5 5 5 5-5',
    left: 'm14 5-7 7 7 7',
    right: 'm10 5 7 7-7 7',
    check: 'm5 12 4 4L19 6',
};

export function LandingIcon({ name }) {
    return <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}

export function ConversationsArt() {
    return <div className={styles.thread}>
        <div className={styles.message}><span aria-hidden="true">A</span><p><strong>Amina</strong>Can we review the new layout?</p></div>
        <div className={styles.message}><span aria-hidden="true">S</span><p><strong>Sam</strong>I left a note at 02:14.</p></div>
        <span className={styles.replies}>2 replies</span>
    </div>;
}

export function BoardArt() {
    return <div className={styles.board}>
        <svg className={styles.connections} viewBox="0 0 270 142" preserveAspectRatio="none" aria-hidden="true">
            <path d="M63 46C121 26 138 64 204 54M63 46c18 28 26 42 84 66M204 54c-8 36-20 41-57 58" fill="none" stroke="currentColor" strokeDasharray="3 4" />
        </svg>
        <span className={styles.pinOne}>Ideas</span><span className={styles.pinTwo}>References</span><span className={styles.pinThree}>Next steps</span>
    </div>;
}

export default function LandingArt({ type }) {
    if (type === 'chat') return <ConversationsArt />;
    if (type === 'board') return <BoardArt />;
    if (type === 'video') return <div className={styles.video}>
        <div className={styles.videoScreen}><LandingIcon name="video" /></div>
        <div className={styles.timeline}><span /></div>
        <small>02:14</small>
    </div>;
    if (type === 'calendar') return <div className={styles.agenda}>
        <div><time dateTime="09:00">09:00</time><span>Team check-in</span></div>
        <div><time dateTime="16:00">16:00</time><span><LandingIcon name="check" />Brief due</span></div>
    </div>;

    return <div className={styles.room}>
        <div className={styles.roomTile}><LandingIcon name="room" /><strong>Design Studio</strong></div>
        <div className={styles.roomTile}><LandingIcon name="room" /><strong>Study Group</strong></div>
    </div>;
}
