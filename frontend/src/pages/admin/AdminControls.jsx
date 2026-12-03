import { NavLink } from 'react-router';
import styles from './AdminControls.module.css';

function ripple(event) {
    const control = event.currentTarget;
    if (control.disabled || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ink = control.querySelector('[data-admin-ink]');
    if (!ink) return;
    const rect = control.getBoundingClientRect();
    const size = Math.hypot(rect.width, rect.height) * 2;
    const pointer = event.type === 'pointerdown';
    ink.getAnimations().forEach(animation => animation.cancel());
    Object.assign(ink.style, { width: `${size}px`, height: `${size}px`,
        left: `${(pointer ? event.clientX - rect.left : rect.width / 2) - size / 2}px`,
        top: `${(pointer ? event.clientY - rect.top : rect.height / 2) - size / 2}px` });
    ink.animate([{ transform: 'scale(0)', opacity: .15 }, { transform: 'scale(1)', opacity: 0 }],
        { duration: 480, easing: 'cubic-bezier(.2,.7,.2,1)' });
}

export function AdminButton({ children, className = '', onClick, onPointerDown, type = 'button', ...props }) {
    return <button {...props} type={type} className={`${styles.control} ${className}`}
        onPointerDown={event => { if (event.button === 0) ripple(event); onPointerDown?.(event); }}
        onClick={event => { if (event.detail === 0) ripple(event); onClick?.(event); }}>
        <span data-admin-ink className={styles.ink} aria-hidden="true"/>{children}
    </button>;
}

export function AdminLink({ children, className = '', onClick, ...props }) {
    return <NavLink {...props} className={`${styles.control} ${className}`}
        onPointerDown={event => { if (event.button === 0) ripple(event); }}
        onClick={event => { if (event.detail === 0) ripple(event); onClick?.(event); }}>
        <span data-admin-ink className={styles.ink} aria-hidden="true"/>{children}
    </NavLink>;
}

const paths = {
    inbox: 'M4 4h16v15H4zM4 12h4l2 3h4l2-3h4',
    user: 'M20 21v-2a7 7 0 0 0-14 0v2M17 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
    logout: 'M9 4H4v16h5m5-12 4 4-4 4M8 12h11',
    refresh: 'M20 7v5h-5M4 17v-5h5M5.5 7a7 7 0 0 1 11.6-2L20 8M4 16l2.9 3a7 7 0 0 0 11.6-2',
    search: 'm21 21-5-5M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',
    arrow: 'M5 12h14m-6-6 6 6-6 6',
    back: 'M19 12H5m6 6-6-6 6-6',
    reply: 'm9 5-6 6 6 6M3 11h10a7 7 0 0 1 7 7v2',
    check: 'm5 12 4 4L19 6',
    clock: 'M12 8v5l3 2M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z',
    mail: 'M3 5h18v14H3zm0 0 9 8 9-8',
    close: 'm6 6 12 12M6 18 18 6',
    shield: 'm12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6zm-4 9 3 3 5-6',
    chat: 'M4 4h16v13H9l-5 4V4Zm4 5h8m-8 4h5',
};
export function AdminIcon({ name, size = 18, ...props }) {
    return <svg {...props} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]}/></svg>;
}
