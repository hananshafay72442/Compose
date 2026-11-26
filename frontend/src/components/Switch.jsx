import { useRef } from 'react';
import styles from './Switch.module.css';

export default function Switch({ className = '', onChange, ...props }) {
    const ripple = useRef(null);
    function change(event) {
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
            ripple.current?.getAnimations().forEach(animation => animation.cancel());
            ripple.current?.animate([
                { transform: 'translate(-50%,-50%) scale(.45)', opacity: .16 },
                { transform: 'translate(-50%,-50%) scale(1)', opacity: .1, offset: .45 },
                { transform: 'translate(-50%,-50%) scale(1.15)', opacity: 0 },
            ], { duration: 420, easing: 'cubic-bezier(.2,0,0,1)' });
        }
        onChange?.(event);
    }
    return <span className={`${styles.switch} ${className}`} data-ui-switch>
        <input {...props} type="checkbox" role="switch" className={styles.input} onChange={change} />
        <span className={styles.track} aria-hidden="true">
            <span className={styles.thumb}>
                <span className={styles.ripple} ref={ripple} />
                <svg className={styles.offIcon} viewBox="0 0 16 16"><path d="m5 5 6 6m0-6-6 6" /></svg>
                <svg className={styles.onIcon} viewBox="0 0 16 16"><path d="m4 8 2.5 2.5L12 5" /></svg>
            </span>
        </span>
    </span>;
}
