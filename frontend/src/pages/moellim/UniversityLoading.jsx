import Skeleton, { SkeletonBar } from '../../components/Skeleton';
import UniversityConnectArt from './UniversityConnectArt';
import styles from './UniversityConnect.module.css';

export function UniversityDirectoryLoading() {
    return <Skeleton label="Loading university connection" className={styles.layout}>
        <div className={styles.searchLabel}><SkeletonBar width={145} height={16} /></div>
        <div className={styles.searchField}><SkeletonBar width={21} height={21} shape="round" /><SkeletonBar width={175} height={14} /></div>
        <UniversityConnectArt />
    </Skeleton>;
}

export function UniversityResultsLoading() {
    return <Skeleton label="Loading universities" className={styles.results}>
        {[63, 52, 69].map(width => <div key={width} className={styles.result}>
            <SkeletonBar width={42} height={44} />
            <span className={`${styles.resultCopy} ${styles.resultLoading}`}>
                <SkeletonBar width={width + '%'} height={15} /><SkeletonBar width={73} height={11} />
            </span>
        </div>)}
    </Skeleton>;
}
