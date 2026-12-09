import { SkeletonBar } from '../../components/Skeleton';
import RoomViewLoading from './RoomViewLoading';
import layout from './RoomWorkspace.module.css';
import styles from './RoomSkeleton.module.css';

export default function RoomSkeleton({ view, backLink }) {
    return <div className={layout.shell} role="status" aria-label="Loading room" aria-busy="true">
        <div className={layout.workspaceHeader}>
            <div className={layout.workspaceBack}>{backLink}</div>
            <SkeletonBar className={layout.desktopSidebarToggle} width={122} height={44} shape="control" />
            <SkeletonBar className={layout.mobileBack} width={42} height={42} shape="control" />
            <div className={layout.roomIdentity} aria-hidden="true">
                <SkeletonBar width={42} height={42} shape="control" />
                <span><SkeletonBar width={113} height={18} /><SkeletonBar width={73} height={11} /></span>
            </div>
            <div className={layout.roomControls} aria-hidden="true">
                {[1, 2, 3].map(item => <SkeletonBar key={item} width={40} height={42} shape="control" />)}
            </div>
        </div>
        <div className={layout.groups} aria-hidden="true">
            <div className={layout.groupHeading}><SkeletonBar width={125} height={19} /><SkeletonBar width={44} height={44} shape="control" /></div>
            <SkeletonBar className={layout.search} width="100%" height={44} shape="control" />
            <div className={layout.conversationList}>
                {[71, 63, 79].map(width => <div key={width} className={layout.groupLink}>
                    <SkeletonBar width={42} height={42} shape="control" />
                    <div className={layout.groupText}>
                        <SkeletonBar width={width + '%'} height={15} /><SkeletonBar width="83%" height={11} /><SkeletonBar width={63} height={10} />
                    </div>
                </div>)}
            </div>
            <div className={layout.workspaceNav}>
                {[103, 85, 118, 78, 93].map(width => <div key={width} className={styles.shortcut}>
                    <SkeletonBar width={17} height={17} /><SkeletonBar width={width} height={13} />
                </div>)}
            </div>
        </div>
        <div className={layout.roomMain} aria-hidden="true">
            <div className={layout.content}><RoomViewLoading view={view} /></div>
        </div>
        <div className={layout.mobileNav} aria-hidden="true">
            {[1, 2, 3, 4, 5, 6].map(item => <div key={item} className={styles.shortcut}>
                <SkeletonBar width={19} height={19} /><SkeletonBar width={32} height={8} />
            </div>)}
        </div>
    </div>;
}
