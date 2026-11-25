import { SkeletonBar } from '../../components/Skeleton';
import layout from './RoomWorkspace.module.css';
import styles from './RoomSkeleton.module.css';

export default function RoomSkeleton({ backLink }) {
    return <div className={layout.shell} role="status" aria-label="Loading room" aria-busy="true">
        <div className={layout.workspaceHeader}>{backLink}<SkeletonBar width={145} height={25} /></div>
        <div className={layout.groups} aria-hidden="true">
            <SkeletonBar width={112} height={20} />
            <SkeletonBar width="100%" height={42} />
            <div className={layout.conversationList}>
                {[1, 2, 3].map(row => <div key={row} className={styles.navItem}>
                    <SkeletonBar width={33} height={33} /><SkeletonBar width={100} height={13} />
                </div>)}
            </div>
            <div className={layout.workspaceNav}>
                {[1, 2, 3, 4].map(row => <div key={row} className={styles.shortcut}>
                    <SkeletonBar width="65%" height={15} />
                </div>)}
            </div>
        </div>
        <div className={layout.roomMain} aria-hidden="true">
            <div className={layout.content}>
                <div className={layout.toolsPage}>
                    <div className={styles.title}><SkeletonBar width={145} height={30} /></div>
                    <div className={layout.toolGrid}>
                        {[1, 2, 3, 4, 5, 6].map(card => <SkeletonBar key={card} width="100%" height={76} />)}
                    </div>
                </div>
            </div>
        </div>
        <div className={layout.mobileNav} aria-hidden="true">
            {[1, 2, 3, 4, 5].map(item => <div key={item} className={styles.shortcut}>
                <SkeletonBar width={24} height={22} />
            </div>)}
        </div>
    </div>;
}
