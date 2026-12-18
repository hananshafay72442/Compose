import { useId } from 'react';
import { idleParticles } from '../../brand/logo/react/particleDrift';
import { logoSweepMarkup } from '../../brand/logo/react/logoSweep';
import '../../brand/logo/react/ComposeLogo.css';

const viewBox = '0 0 16 16';
const panels = [
    { d: 'm3 5 3-3h5l2 2-2 2-1-1H7L5 7Z', fill: 'var(--brand-top, #6452eb)' },
    { d: 'm2.5 6 2 2v1l-2 2Z', fill: 'var(--brand-spine, #332782)' },
    { d: 'm3 12 2-2 2 1h3l1-1 2 2-2 2H6Z', fill: 'var(--brand-base, #9182f5)' },
];

export default function ComposeIcon({ animated = true }) {
    const id = useId();
    const faces = panels.map(({ d, fill }) => <path key={d} d={d} fill={fill} />);
    if (!animated) {
        return <svg viewBox={viewBox} width="34" height="34" aria-hidden="true">{faces}</svg>;
    }
    return (
        <svg xmlns="http://www.w3.org/2000/svg" viewBox={viewBox} width="28" height="28"
            className="cp-dashboard-icon" role="img" aria-label="Compose">
            <title>Compose</title>
            <g className="cp-sweep-solid">
                <g className="cp-faces">{faces}</g>
            </g>
            <g className="cp-idle-particles" transform="translate(1.6 .64) scale(.123 .136)" aria-hidden="true"
                dangerouslySetInnerHTML={{ __html: idleParticles }} />
            <g dangerouslySetInnerHTML={{ __html: logoSweepMarkup(panels, id, viewBox, .32) }} />
        </svg>
    );
}
