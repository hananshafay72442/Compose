import { Link } from 'react-router';
import styles from './LandingCta.module.css';

export default function LandingCta({ children, className = '', to, onClick }) {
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

    const Control = to ? Link : 'button';
    const destination = to ? { to } : { type: 'button' };
    return (
        <Control {...destination} className={`${styles.link} ${className}`} onClick={onClick}
            onPointerEnter={setRippleOrigin} onPointerDown={startPress}
            onPointerUp={endPress} onPointerCancel={endPress}>
            <span>{children}</span>
        </Control>
    );
}
