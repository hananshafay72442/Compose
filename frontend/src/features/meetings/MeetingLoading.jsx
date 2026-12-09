import { SkeletonBar } from '../../components/Skeleton';
import styles from './Meeting.module.css';
import lobby from './MeetingLobby.module.css';

export function ParticipantLoadingTile() {
    return <article className={styles.tile} role="status" aria-label="Connecting to the call" aria-busy="true">
        <SkeletonBar className={styles.avatar} width="clamp(54px, 11vmin, 110px)" height="auto" shape="round" />
        <span className={styles.tileLabel}><SkeletonBar width={94} height={14} /></span>
    </article>;
}

export function MeetingLoading() {
    return <section className={styles.meeting} role="status" aria-label="Loading meeting" aria-busy="true">
        <div className={styles.header} aria-hidden="true">
            <div className={styles.identity}><SkeletonBar className={styles.meetingMark} width={42} height={42} /><SkeletonBar width={124} height={22} /></div>
            <div className={styles.headerActions}><SkeletonBar width={44} height={44} shape="round" /><SkeletonBar width={68} height={44} shape="pill" /></div>
        </div>
        <div className={styles.tools} aria-hidden="true">
            {[64, 108, 69].map(width => <SkeletonBar key={width} width={width} height={46} shape="control" />)}
        </div>
        <div className={styles.body} aria-hidden="true">
            <div className={styles.tiles} data-count="1"><ParticipantLoadingTile /></div>
        </div>
        <div className={styles.footer} aria-hidden="true">
            <div className={styles.controlRail}>
                <div className={styles.deviceControls}><SkeletonBar className={styles.loadingDevice} width={84} height="var(--call-size)" shape="pill" /><SkeletonBar className={styles.loadingDevice} width={84} height="var(--call-size)" shape="pill" /></div>
                <div className={styles.callActions}>{[1, 2, 3, 4].map(index => <SkeletonBar key={index} width="var(--call-size)" height="var(--call-size)" shape="round" />)}</div>
            </div>
        </div>
    </section>;
}

export function MeetingLobbyLoading() {
    return <div className={lobby.lobby} role="status" aria-label="Loading meeting lobby" aria-busy="true">
        <div className={lobby.panel} aria-hidden="true">
            <div className={lobby.stage}><SkeletonBar className={lobby.art} width="min(100%, 344px)" height="auto" shape="control" /><div className={lobby.desktopPreview}><SkeletonBar width={140} height={20}/><SkeletonBar className={lobby.previewSkeleton} width="100%" height="auto" shape="control"/><div className={lobby.deviceStatus}><SkeletonBar width={110} height={34} shape="control"/><SkeletonBar width={90} height={34} shape="control"/></div></div></div>
            <div className={lobby.content}>
                <SkeletonBar width={190} height={35} /><SkeletonBar width="86%" height={16} /><SkeletonBar width="66%" height={13} />
                <div className={lobby.actions}><SkeletonBar width={120} height={44} shape="control" /><SkeletonBar width={152} height={44} shape="control" /></div>
            </div>
        </div>
    </div>;
}
