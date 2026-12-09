import Skeleton, { SkeletonBar } from '../../components/Skeleton';
import './workbench.css';

export default function VideoLibraryLoading({ detail = false } = {}) {
    return <Skeleton label="Loading shared YouTube videos">
        {!detail && <div className="wb-desktop-library-loading" aria-hidden="true"><SkeletonBar width="min(100%,320px)" height={44} shape="control"/><div className="wb-video-grid">{[70,85,62].map(width=><div key={width} className="wb-video-card"><SkeletonBar className="wb-video-card-preview" width="100%" height="auto"/><div className="wb-video-card-copy compose-skeleton-lines"><SkeletonBar width={width+"%"} height={16}/><SkeletonBar width="44%" height={13}/></div></div>)}</div></div>}
        <div className={detail ? "wb-review-loading" : "wb-review-loading wb-review-loading-compact"}>
        <div className="wb-field wb-library-select">
            <SkeletonBar width={117} height={13} />
            <SkeletonBar width="100%" height={43} shape="control" />
        </div>
        <div className="wb-layout">
            <div className="wb-column">
                <div className="wb-card wb-player-card">
                    <div className="wb-player-heading"><SkeletonBar width={162} height={18} /><SkeletonBar width={61} height={21} shape="pill" /></div>
                    <SkeletonBar className="wb-video-shell" width="100%" height="auto" />
                    <div className="wb-player-meta"><SkeletonBar width="64%" height={13} /></div>
                </div>
            </div>
            <div className="wb-card wb-notes-panel">
                <div className="wb-card-head"><SkeletonBar width={108} height={17} /></div>
                <div className="wb-filters">
                    <SkeletonBar width="100%" height={40} shape="control" /><SkeletonBar width="100%" height={40} shape="control" />
                </div>
                <div className="wb-notes-list">
                    {[76, 61, 81].map(width => <div className="wb-note compose-skeleton-lines" key={width}>
                        <div className="wb-note-head"><SkeletonBar width={28} height={28} shape="round" /><SkeletonBar width={74} height={12} /></div>
                        <SkeletonBar width={width + '%'} height={13} /><SkeletonBar width="57%" height={11} />
                    </div>)}
                </div>
            </div>
        </div></div>
    </Skeleton>;
}
