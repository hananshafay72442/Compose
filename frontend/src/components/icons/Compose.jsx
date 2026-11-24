import { idleParticles } from '../../brand/logo/react/particleDrift';
import '../../brand/logo/react/ComposeLogo.css';

export default function ComposeIcon() {
    return (
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="28" height="28"
            className="cp-dashboard-icon" role="img" aria-label="Compose">
            <title>Compose</title>
            <g className="cp-faces">
                <path fill="var(--brand-top, #6452eb)" d="m3 5 3-3h5l2 2-2 2-1-1H7L5 7Z"/>
                <path fill="var(--brand-spine, #332782)" d="m2.5 6 2 2v1l-2 2Z"/>
                <path fill="var(--brand-base, #9182f5)" d="m3 12 2-2 2 1h3l1-1 2 2-2 2H6Z"/>
            </g>
            <g className="cp-idle-particles" transform="translate(1.6 .64) scale(.123 .136)" aria-hidden="true"
                dangerouslySetInnerHTML={{ __html: idleParticles }} />
        </svg>
    );
}
