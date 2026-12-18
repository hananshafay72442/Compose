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
            <SkeletonBar className={lobby.previewSkeleton} width="100%" height="auto" />
            <div className={lobby.content}>
                <SkeletonBar width="88%" height={36} />
                <div className="compose-skeleton-lines">
                    <SkeletonBar width="95%" height={18} /><SkeletonBar width="65%" height={18} />
                </div>
                <div className={lobby.actions}>
                    <SkeletonBar width="100%" height={54} shape="control" />
                    <SkeletonBar width={147} height={20} />
                </div>
            </div>
        </div>
    </div>;
}
