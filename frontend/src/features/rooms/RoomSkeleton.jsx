import { SkeletonBar } from '../../components/Skeleton';
import layout from './RoomWorkspace.module.css';
import styles from './RoomSkeleton.module.css';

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
                {[104, 110, 78, 116, 82, 60].map((width, index) => <div key={index} className={styles.tabItem}><SkeletonBar width={width} height={13} /></div>)}
            </div>
            <div className={`${layout.content} ${styles.content}`} aria-hidden="true">
                <div className={styles.chatHeader}><SkeletonBar width={42} height={42} /><SkeletonBar width={110} height={18} /></div>
                <div className={styles.chatRows}>{[0,1,2,3].map((row) => <div className={styles.chatRow} key={row} data-mine={row % 2 === 1}>
                    <SkeletonBar width={row % 2 ? '32%' : '43%'} height={40} />
                </div>)}</div>
                <div className={styles.chatComposer}><SkeletonBar width="100%" height={46} /></div>
            </div>
        </div>
    </div>;
}
