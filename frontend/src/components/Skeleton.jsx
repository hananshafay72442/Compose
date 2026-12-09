import './Skeleton.css';

export function SkeletonBar({ width = '80%', height = 14, className = '', shape }) {
    return <span className={`compose-skeleton-bar ${className}`} data-shape={shape}
        style={{ width, height }} aria-hidden="true" />;
}

export default function Skeleton({ label, className, children }) {
    return <div className="compose-skeleton" role="status" aria-label={label} aria-busy="true">
        <div className={className} aria-hidden="true">{children}</div>
    </div>;
}
