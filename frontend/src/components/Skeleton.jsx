import './Skeleton.css';

export function SkeletonBar({ width = '80%', height = 14, className = '' }) {
  return <span className={`compose-skeleton-bar ${className}`} style={{ width, height }} />;
}

export default function Skeleton({ kind = 'cards', count = 2 }) {
  if (kind === 'announcement-list') {
    return <div className="compose-skeleton compose-skeleton--announcement-list" role="status" aria-label="Loading announcements" aria-busy="true">
      {Array.from({ length: count }, (_, i) => <div key={i} className="compose-skeleton-announcement" aria-hidden="true">
        <SkeletonBar width="64%" height={18} />
        <SkeletonBar width={65} height={10} />
        <SkeletonBar width="94%" height={13} />
        <SkeletonBar width="72%" height={13} />
      </div>)}
    </div>;
  }
  if (kind === 'event-rows') {
    return <div className="compose-skeleton compose-skeleton--event-rows" role="status" aria-label="Loading events" aria-busy="true">
      <div className="compose-skeleton-event-list" aria-hidden="true">
        {Array.from({ length: count }, (_, i) => <div key={i} className="compose-skeleton-event-row">
          <div className="compose-skeleton-event-date"><SkeletonBar width={23} height={22} /><SkeletonBar width={26} height={9} /></div>
          <div className="compose-skeleton-event-info"><SkeletonBar width="80%" height={14} /><SkeletonBar width="60%" height={10} /></div>
          <SkeletonBar width={10} height={10} />
        </div>)}
      </div>
    </div>;
  }
  if (kind === 'deadline-rows') {
    return <div className="compose-skeleton compose-skeleton--deadline-rows" role="status" aria-label="Loading deadlines" aria-busy="true">
      {Array.from({ length: count }, (_, i) => <div key={i} className="compose-skeleton-deadline" aria-hidden="true">
        <span className="compose-skeleton-deadline-marker" />
        <div className="compose-skeleton-deadline-info"><div><SkeletonBar width="80%" height={13} /></div><div><SkeletonBar width="64%" height={10} /></div></div>
      </div>)}
    </div>;
  }
  return <div className={`compose-skeleton compose-skeleton--${kind}`} role="status" aria-label="Loading content" aria-busy="true">
    {Array.from({ length: kind === 'cards' ? 6 : 4 }, (_, i) => <div key={i} className="compose-skeleton-item" aria-hidden="true">
      <span /><span /><span />
    </div>)}
  </div>;
}
