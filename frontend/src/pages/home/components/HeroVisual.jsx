import { useEffect, useId, useRef } from 'react';
import { LandingIcon } from './LandingArt';
import styles from './Hero.module.css';

const clamp = (value) => Math.max(-1, Math.min(1, value));

export default function HeroVisual() {
    const visual = useRef(null);
    const id = useId();

    useEffect(() => {
        const layer = visual.current;
        const hero = layer.closest('section');
        const reduced = matchMedia('(prefers-reduced-motion: reduce)');
        const current = { x: 0, y: 0 };
        const target = { x: 0, y: 0 };
        let frame = 0;

        function draw() {
            frame = 0;
            current.x += (target.x - current.x) * .13;
            current.y += (target.y - current.y) * .13;
            const settled = Math.hypot(target.x - current.x, target.y - current.y) < .12;
            if (settled) Object.assign(current, target);
            layer.style.setProperty('--follow-x', `${current.x.toFixed(2)}px`);
            layer.style.setProperty('--follow-y', `${current.y.toFixed(2)}px`);
            layer.style.setProperty('--follow-tilt', `${(current.x / 7).toFixed(2)}deg`);
            if (!settled) frame = requestAnimationFrame(draw);
        }

        function move(event) {
            if (reduced.matches || (event.pointerType === 'touch' && !event.buttons)) return;
            const rect = hero.getBoundingClientRect();
            const limit = event.pointerType === 'touch' ? 9 : 22;
            target.x = limit * clamp(2 * (event.clientX - rect.left) / rect.width - 1);
            target.y = limit * clamp(2 * (event.clientY - rect.top) / rect.height - 1);
            if (!frame) frame = requestAnimationFrame(draw);
        }

        function release() {
            target.x = 0;
            target.y = 0;
            if (!frame && !reduced.matches) frame = requestAnimationFrame(draw);
        }

        function reset() {
            cancelAnimationFrame(frame);
            frame = 0;
            Object.assign(current, { x: 0, y: 0 });
            Object.assign(target, current);
            layer.style.removeProperty('--follow-x');
            layer.style.removeProperty('--follow-y');
            layer.style.removeProperty('--follow-tilt');
        }

        const visibility = new IntersectionObserver(([entry]) => {
            layer.dataset.offscreen = String(!entry.isIntersecting);
            if (!entry.isIntersecting) reset();
        });
        visibility.observe(layer);
        hero.addEventListener('pointermove', move, { passive: true });
        hero.addEventListener('pointerdown', move, { passive: true });
        hero.addEventListener('pointerleave', release);
        hero.addEventListener('pointerup', release);
        hero.addEventListener('pointercancel', release);
        reduced.addEventListener('change', reset);

        return () => {
            visibility.disconnect();
            hero.removeEventListener('pointermove', move);
            hero.removeEventListener('pointerdown', move);
            hero.removeEventListener('pointerleave', release);
            hero.removeEventListener('pointerup', release);
            hero.removeEventListener('pointercancel', release);
            reduced.removeEventListener('change', reset);
            reset();
        };
    }, []);

    return (
        <div className={styles.visual} ref={visual} aria-hidden="true">
            <div className={styles.blob} />
            <svg className={styles.orbit} viewBox="0 0 560 490" fill="none">
                <defs>
                    <linearGradient id={`${id}-ribbon`} x1="170" y1="100" x2="428" y2="379" gradientUnits="userSpaceOnUse">
                        <stop className={styles.ribbonLight} />
                        <stop offset=".39" className={styles.ribbonCenter} />
                        <stop offset="1" className={styles.ribbonDepth} />
                    </linearGradient>
                    <linearGradient id={`${id}-return`} x1="202" y1="394" x2="377" y2="141" gradientUnits="userSpaceOnUse">
                        <stop className={styles.ribbonDepth} />
                        <stop offset=".54" className={styles.ribbonCenter} />
                        <stop offset="1" className={styles.ribbonLight} />
                    </linearGradient>
                </defs>
                <g className={styles.orbitLines}>
                    <ellipse cx="280" cy="246" rx="243" ry="125" transform="rotate(-27 280 246)" strokeDasharray="3 7" />
                    <ellipse cx="280" cy="246" rx="202" ry="153" transform="rotate(34 280 246)" opacity=".6" />
                    <path d="M282 40v43m-21-21h42M485 317v31m-15-15h30M113 310v26m-13-13h26" />
                    <circle cx="448" cy="135" r="4" fill="currentColor" />
                    <circle cx="106" cy="205" r="3" fill="currentColor" />
                </g>
                <g className={styles.ribbon}>
                    <path d="M157 285c-36-62 17-152 98-177 72-22 151 7 163 56 13 54-50 109-123 126-69 17-119-5-115-42 3-31 43-58 90-66 38-7 72 0 86 16" stroke={`url(#${id}-return)`} strokeWidth="37" strokeLinecap="round" />
                    <path d="M218 371c-42-21-41-74 0-109 38-32 96-50 142-42 51 9 73 44 47 81-26 39-101 68-163 63-62-5-103-40-96-79 6-36 35-70 77-90" stroke={`url(#${id}-ribbon)`} strokeWidth="42" strokeLinecap="round" />
                    <path d="M157 278c7-31 32-60 65-78m7 157c54 18 137-11 169-51 22-28 16-56-16-72m-179-93c51-39 136-46 185-9" stroke="var(--text-on-accent)" strokeOpacity=".47" strokeWidth="1.6" strokeLinecap="round" />
                    <path d="M219 281c31-31 89-52 134-47m-88-106c46-14 98-10 122 11" stroke="var(--text-on-accent)" strokeOpacity=".27" strokeWidth="1" strokeLinecap="round" />
                </g>
                <circle className={styles.satellite} cx="441" cy="357" r="8" fill="var(--brand-base)" />
                <circle className={styles.satelliteSmall} cx="124" cy="140" r="5" fill="var(--brand-top)" />
            </svg>
            <div className={`${styles.note} ${styles.noteTop}`}>
                <span className={styles.noteIcon}><LandingIcon name="room" /></span>
                <div><strong>Design Studio</strong><small>Project room</small></div>
            </div>
            <div className={`${styles.note} ${styles.noteBottom}`}>
                <span className={styles.noteIcon}><LandingIcon name="video" /></span>
                <div><strong>Prototype review</strong><small>02:14 · Video note</small></div>
            </div>
        </div>
    );
}
