import Skeleton, { SkeletonBar } from '../../components/Skeleton';
import styles from './Deadlines.module.css';
import countdown from './DeadlineCountdown.module.css';

export function CountdownLoading() {
    return <span className={countdown.countdown} aria-hidden="true">
        {Array.from({ length: 4 }, (_, index) => <span className={countdown.unit} key={index}>
            <SkeletonBar width={17} height={16} /><SkeletonBar width={14} height={6} />
        </span>)}
    </span>;
}

export function DeadlineRowsLoading({ count = 3, grouped = false, showSource = false }) {
    return <Skeleton label="Loading deadlines" className={styles.list}>
        {grouped && <div className={`${styles.groupHeading} ${countdown.tone}`} data-state="upcoming">
            <SkeletonBar width={68} height={13} />
        </div>}
        {Array.from({ length: count }, (_, index) => <div key={index} className={`${styles.card} ${countdown.tone}`} data-state="upcoming">
            <div className={styles.cardRow}>
                <div className={styles.cardSummary}>
                    <div className={styles.itemContent}>
                        <SkeletonBar width={`${[72, 54, 63][index % 3]}%`} height={17} />
                        {showSource && <SkeletonBar width={92} height={11} />}
                    </div>
                    <div className={styles.schedule}>
                        <CountdownLoading />
                        <span className={styles.dueDate}><SkeletonBar width={65} height={10} /><SkeletonBar width={42} height={10} /></span>
                    </div>
                </div>
                <span className={styles.moreButton}><SkeletonBar width={18} height={5} /></span>
            </div>
        </div>)}
    </Skeleton>;
}
