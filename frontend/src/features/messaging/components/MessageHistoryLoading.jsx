import Skeleton, { SkeletonBar } from '../../../components/Skeleton';
import '../messaging.css';

export default function MessageHistoryLoading() {
    return <Skeleton label="Loading messages">
        <ol className="rm-message-list">
            <li className="rm-message-day"><SkeletonBar width={80} height={13} /></li>
            {[190, 142, 239, 170].map((width, index) => <li key={width} className={`rm-message${index % 2 ? ' rm-message--mine' : ''}`}>
                {index % 2 === 0 && <SkeletonBar className="rm-message-avatar" width={32} height={32} shape="round" />}
                <div className="rm-message-content">
                    <div className="rm-bubble compose-skeleton-lines">
                        <SkeletonBar width={width} height={13} />
                        {index % 2 === 0 && <SkeletonBar width="63%" height={13} />}
                    </div>
                </div>
            </li>)}
        </ol>
    </Skeleton>;
}
