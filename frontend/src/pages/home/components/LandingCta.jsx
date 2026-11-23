import { Link } from 'react-router';
import styles from './LandingCta.module.css';

export default function LandingCta({ children, className = '', to }) {
    function setRippleOrigin(event) {
        const link = event.currentTarget;
        const bounds = link.getBoundingClientRect();
        link.style.setProperty('--cta-x', `${event.clientX - bounds.left}px`);
        link.style.setProperty('--cta-y', `${event.clientY - bounds.top}px`);
    }

    function startPress(event) {
        setRippleOrigin(event);
        if (event.pointerType !== 'mouse') event.currentTarget.dataset.pressed = 'true';
    }

    function endPress(event) {
        delete event.currentTarget.dataset.pressed;
    }

    return (
        <Link to={to} className={`${styles.link} ${className}`}
            onPointerEnter={setRippleOrigin} onPointerDown={startPress}
            onPointerUp={endPress} onPointerCancel={endPress}>
            <span>{children}</span>
        </Link>
    );
}
