import Skeleton, { SkeletonBar } from '../../components/Skeleton';
import styles from './ResourceLibrary.module.css';

export default function LibraryLoading() {
    return <Skeleton label="Loading resources" className={styles.itemGrid}>
        {[69, 78, 60, 73].map(width => <article className={styles.resourceCard} key={width}>
            <div className={styles.resourceHead}>
                <SkeletonBar className={styles.resourceIcon} width={34} height={40} shape="control" />
                <div className={styles.resourceTitle}><SkeletonBar width={width + '%'} height={16} />
                    <SkeletonBar width="53%" height={11} /><SkeletonBar width="78%" height={11} /></div>
                <SkeletonBar width={26} height={25} shape="control" />
            </div>
            <div className={styles.resourceFooter}><SkeletonBar width={65} height={12} /></div>
        </article>)}
    </Skeleton>;
}
