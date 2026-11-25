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
            </div>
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
    return <div className={layout.shell} role="status" aria-label="Loading room" aria-busy="true">
        <div className={layout.workspaceHeader}>{backLink}<SkeletonBar width={145} height={25} /></div>
        <div className={layout.groups} aria-hidden="true">
            <SkeletonBar width={112} height={20} />
            <SkeletonBar width="100%" height={42} />
            {[1, 2, 3].map(row => <div key={row} className={styles.navItem}>
                <SkeletonBar width={33} height={33} /><SkeletonBar width={100} height={13} />
            </div>)}
        </div>
        <div className={layout.roomMain}>
            <div className={layout.roomTabs} aria-hidden="true">
                {[60, 82, 78, 116, 42, 60].map((width, index) => <div key={index} className={styles.tabItem}><SkeletonBar width={width} height={13} /></div>)}
            </div>
            <div className={`${layout.content} ${styles.content}`}><OverviewPlaceholder /></div>
        </div>
    </div>;
}
