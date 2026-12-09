import Skeleton, { SkeletonBar } from '../../components/Skeleton';
import styles from './Events.module.css';

export default function EventListLoading({ compact = false, past = false }) {
    return <Skeleton label="Loading events" className={styles.list}>
        {[72, 56, 66].map(width => <article className={styles.card} key={width}>
            {!compact && <div className={styles.date}><SkeletonBar width={22} height={22} /><SkeletonBar width={27} height={10} /></div>}
            <div className={`${styles.eventBody} compose-skeleton-lines`}>
                <SkeletonBar width={76} height={15} shape="pill" />
                <SkeletonBar width={width + '%'} height={19} />
                <SkeletonBar width="48%" height={12} />
                {!compact && !past && <span className={styles.reminder}><SkeletonBar width={105} height={12} /><SkeletonBar width={124} height={36} shape="control" /></span>}
            </div>
        </article>)}
    </Skeleton>;
}
