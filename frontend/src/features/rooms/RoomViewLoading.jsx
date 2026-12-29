import Skeleton, { SkeletonBar } from '../../components/Skeleton';
import { DeadlineRowsLoading } from '../deadlines/DeadlineLoading';
import { MeetingLobbyLoading } from '../meetings/MeetingLoading';
import MessageHistoryLoading from '../messaging/components/MessageHistoryLoading';
import TasksLoading from '../tasks/TasksLoading';
import LibraryLoading from '../library/LibraryLoading';
import VideoLibraryLoading from '../video-workbench/VideoLibraryLoading';
import gpa from '../gpa/Gpa.module.css';
import layout from './RoomWorkspace.module.css';
import overview from './MobileRoomOverview.module.css';
import styles from './RoomSkeleton.module.css';

export function BoardLoading({ visual = false }) {
    return <Skeleton label={visual ? 'Loading Visual Board' : 'Loading whiteboard'} className={styles.board}>
        <div className={styles.boardHeader}><SkeletonBar width={172} height={19} /><SkeletonBar width={86} height={36} shape="control" /></div>
        <div className={styles.boardTools}>{[1, 2, 3, 4, 5].map(item => <SkeletonBar width={30} height={30} key={item} />)}</div>
        <SkeletonBar className={styles.boardZoom} width={129} height={37} shape="control" />
    </Skeleton>;
}

function OverviewLoading() {
    return <Skeleton label="Loading room overview" className={overview.page}>
        <div>
            <div className={overview.heading}><SkeletonBar width={98} height={18} /></div>
            <ul className={overview.rows}>
                {[116, 87, 128, 96, 102].map(width => <li key={width}><div className={overview.row}>
                    <SkeletonBar width={36} height={36} /><div className={`${overview.copy} compose-skeleton-lines`}>
                        <SkeletonBar width={width} height={15} /><SkeletonBar width={148} height={11} />
                    </div>
                </div></li>)}
            </ul>
        </div>
        <div className={overview.conversations}>
            <div className={overview.heading}><SkeletonBar width={124} height={18} /><SkeletonBar width={20} height={20} shape="round" /></div>
            <div className={layout.conversationList}>
                {[120, 72, 143].map(width => <div key={width} className={layout.groupLink}>
                    <SkeletonBar width={48} height={48} shape="round" />
                    <div className={layout.groupText}>
                        <SkeletonBar width={width} height={16} /><SkeletonBar width={48} height={11} />
                        <SkeletonBar className={layout.groupPreview} width="83%" height={13} />
                    </div>
                </div>)}
            </div>
        </div>
    </Skeleton>;
}

function ChatLoading() {
    return <div className={styles.chat}>
        <div className="rm-header" aria-hidden="true">
            <SkeletonBar width={40} height={40} shape="round" /><div className="compose-skeleton-lines"><SkeletonBar width={121} height={19} /><SkeletonBar width={76} height={11} /></div>
        </div>
        <MessageHistoryLoading />
        <div className="rm-composer" aria-hidden="true"><SkeletonBar width="100%" height={46} shape="control" /></div>
    </div>;
}

function ToolTilesLoading() {
    return <Skeleton label="Loading room tools" className={layout.toolsPage}>
        <SkeletonBar className={styles.title} width={128} height={27} />
        <ul className={layout.toolGrid}>
            {[91, 103, 89, 116, 72].map(width => <li className={styles.toolTile} key={width}>
                <SkeletonBar className={layout.toolThumbnail} width="100%" height="auto" />
                <SkeletonBar width={width} height={15} />
                <SkeletonBar width="75%" height={12} />
            </li>)}
        </ul>
    </Skeleton>;
}

function GpaLoading() {
    return <Skeleton label="Loading GPA calculator" className={gpa.page}>
        <div className={gpa.toolbar}>
            <SkeletonBar width="32%" height={42} shape="control" />
            <SkeletonBar className={gpa.loadingSemester} width="40%" height={42} shape="control" />
            <SkeletonBar width={42} height={42} shape="control" />
        </div>
        <div className={gpa.summary}>
            <div className={gpa.score}><SkeletonBar width={96} /><SkeletonBar width={72} height={24} /></div>
            <div className={gpa.metrics}>
                {[1, 2].map(item => <div key={item}><SkeletonBar width={90} /><SkeletonBar width={50} height={22} /></div>)}
            </div>
        </div>
        <div className={gpa.panel}>
            <div className={gpa.bar}><SkeletonBar width={86} height={16} /></div>
            {[1, 2, 3, 4].map(item => <div className={gpa.row} key={item}>
                <SkeletonBar width="85%" /><SkeletonBar className={gpa.hours} width={24} />
                <SkeletonBar width="100%" height={42} shape="control" />
                <SkeletonBar width={30} height={26} /><SkeletonBar className={gpa.points} width={30} />
            </div>)}
        </div>
    </Skeleton>;
}

export default function RoomViewLoading({ view }) {
    if (view === 'overview') return <OverviewLoading />;
    if (view === 'chat') return <ChatLoading />;
    if (view === 'meeting') return <MeetingLobbyLoading />;
    if (view === 'board' || view === 'visual-board') return <BoardLoading visual={view === 'visual-board'} />;
    if (view === 'tools') return <ToolTilesLoading />;
    if (view === 'gpa') return <GpaLoading />;
    if (view === 'groups') return null;

    if (view === 'library' || view === 'videos' || view === 'tasks' || view === 'deadlines') {
        return <div className={layout.toolsPage}>
            <SkeletonBar className={styles.title} width={156} height={27} />
            <div className={styles.toolbar}>
                <SkeletonBar width={168} height={40} shape="control" />
                <SkeletonBar width={87} height={40} shape="control" />
            </div>
            {view === 'library' ? <LibraryLoading /> : view === 'videos' ? <div className="wb-library"><VideoLibraryLoading /></div> :
                view === 'tasks' ? <TasksLoading /> : <DeadlineRowsLoading />}
        </div>;
    }

    return <Skeleton label={view === 'announcements' ? 'Loading announcements' : view === 'settings' ? 'Loading room settings' : 'Loading contributions'}
        className={layout.toolsPage}>
        <SkeletonBar className={styles.title} width={163} height={27} />
        <div className={styles.detailCards} data-view={view}>
            {[54, 69].map(width => <div key={width} className={`${styles.detailCard} compose-skeleton-lines`}>
                <SkeletonBar width={width + '%'} height={17} />
                <SkeletonBar width="85%" height={13} />
                {view === 'settings' ? <SkeletonBar width="100%" height={42} shape="control" /> : <SkeletonBar width="71%" height={13} />}
            </div>)}
        </div>
    </Skeleton>;
}
