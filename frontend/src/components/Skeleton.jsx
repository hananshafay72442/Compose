import './Skeleton.css';

export default function Skeleton({ kind = 'cards' }) {
  return <div className={`compose-skeleton compose-skeleton--${kind}`} role="status" aria-label="Loading content" aria-busy="true">
    {Array.from({ length: kind === 'cards' ? 6 : 4 }, (_, i) => <div key={i} className="compose-skeleton-item" aria-hidden="true">
      <span /><span /><span />
    </div>)}
  </div>;
}
