import Skeleton, { SkeletonBar } from '../../components/Skeleton';
import styles from './RoomTasks.module.css';

export default function TasksLoading({ active = 'todo' }) {
    return <Skeleton label="Loading tasks" className={styles.columns}>
        {['todo', 'in_progress', 'completed'].map((status, index) => <div key={status} className={styles.column}
            data-status={status} data-mobile-active={status === active}>
            <div className={styles.columnHeader}><SkeletonBar width={93} height={15} /><SkeletonBar width={20} height={20} /></div>
            {[76, 60].slice(0, index ? 1 : 2).map(width => <div className={styles.task} key={width}>
                <div className={styles.cardTop}><SkeletonBar width={54} height={13} shape="pill" /><SkeletonBar width={20} height={7} /></div>
                <SkeletonBar width={width + '%'} height={17} />
                <div className={styles.cardFooter}><SkeletonBar width={24} height={24} shape="round" /><SkeletonBar width={56} height={12} /></div>
            </div>)}
        </div>)}
    </Skeleton>;
}
