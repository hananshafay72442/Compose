import Skeleton, { SkeletonBar } from '../../components/Skeleton';
import layout from './RoomWorkspace.module.css';
import overview from './RoomOverview.module.css';
import styles from './RoomSkeleton.module.css';

function SectionHeading({ title, announcement = false }) {
    return <div className={overview.sectionHeading}>
        <h2>{title}</h2>
        {announcement ? <SkeletonBar width={168} height={42} /> : <div className={overview.actionGroup}>
            <SkeletonBar width={72} height={32} /><SkeletonBar width={60} height={28} />
        </div>}
    </div>;
}

function OverviewPlaceholder() {
    return <div className={overview.overview} aria-hidden="true">
        <div className={overview.intro}>
            <div className={overview.introTop}>
                <div className={overview.overviewIdentity}>
                    <SkeletonBar width={180} height="clamp(34px, 3.6vw, 46px)" />
                    <SkeletonBar width={76} height={34} />
                    <SkeletonBar width={120} height={37} />
                </div>
                <div className={overview.newGroup}>
                    <div className={overview.groupFields}><SkeletonBar width={62} height={12} /><SkeletonBar width={140} height={36} /><SkeletonBar width={36} height={36} /></div>
                </div>
            </div>
            <h2 className={overview.overviewHeading}>Overview</h2>
        </div>
        <div className={overview.columns}>
            <section><SectionHeading title="Announcements" announcement /><Skeleton kind="announcement-list" /></section>
            <div className={overview.side}>
                <section><SectionHeading title="Upcoming events" /><Skeleton kind="event-rows" /></section>
                <section><SectionHeading title="Deadlines" /><Skeleton kind="deadline-rows" /></section>
            </div>
        </div>
    </div>;
}

export default function RoomSkeleton({ backLink }) {
    return <div className={`${layout.shell} ${styles.frame}`} role="status" aria-label="Loading room" aria-busy="true">
        <div className={`${layout.groups} ${styles.sidebar}`}>
            <div className={`${layout.roomIdentity} ${styles.identity}`}>
                <div className={styles.back}>{backLink || <SkeletonBar width={65} height={16} />}</div>
                <div className={styles.name} aria-hidden="true"><SkeletonBar width="70%" height="var(--room-skeleton-name-height, 27px)" /></div>
                <div className={styles.meta} aria-hidden="true"><SkeletonBar width="82%" height={11} /></div>
                <div className={layout.roomControls} aria-hidden="true"><SkeletonBar width={88} height={40} /><SkeletonBar width={40} height={40} /></div>
            </div>
            <div className={`${styles.navigation} ${styles.toolsNavigation}`} aria-hidden="true">
                {[88, 100, 118, 55, 76].map((width, index) => <div key={index} className={styles.navItem}><SkeletonBar width={19} height={19} /><SkeletonBar width={width} height={13} /></div>)}
            </div>
            <div className={layout.groupHeading} aria-hidden="true"><SkeletonBar width={95} height={14} /><SkeletonBar width={12} height={11} /></div>
            <div className={styles.navigation} aria-hidden="true">
                {[70, 100].map(width => <div key={width} className={styles.navItem}><SkeletonBar width={19} height={19} /><SkeletonBar width={width} height={13} /></div>)}
            </div>
        </div>
        <div className={`${layout.content} ${styles.content}`}><OverviewPlaceholder /></div>
    </div>;
}
