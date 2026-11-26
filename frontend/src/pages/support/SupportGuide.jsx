import { useEffect, useId, useRef } from 'react';
import guide from './support-guide.webp';
import styles from './SupportGuide.module.css';

export default function SupportGuide({ className = '', facing = 'right' }) {
    const id = useId();
    const element = useRef(null);
    const left = facing === 'left';
    useEffect(() => {
        const node = element.current;
        let visible = true;
        const update = () => { node.dataset.paused = String(!visible || document.hidden); };
        const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; update(); });
        observer.observe(node);
        document.addEventListener('visibilitychange', update);
        update();
        return () => { observer.disconnect(); document.removeEventListener('visibilitychange', update); };
    }, []);
    return <svg ref={element} className={`${styles.guide} ${className}`} viewBox="20 20 440 403" fill="none" aria-hidden="true" focusable="false">
        <defs>
            <clipPath id={`${id}-person`}><path d="M0 0h260v222h220v217H0Z" /></clipPath>
        </defs>
        <g transform={left ? 'translate(480 0) scale(-1 1)' : undefined}>
            <g className={styles.person}><image href={guide} width="480" height="439" clipPath={`url(#${id}-person)`} /></g>
        </g>
        <g transform={left ? 'translate(480 0) scale(-1 1)' : undefined}>
            <g className={styles.question}>
                <path d="M307 34c-23 0-42 17-42 39 0 9 3 17 8 24l-7 19 24-10c5 2 11 3 17 3 24 0 43-17 43-37s-19-38-43-38Z" fill="#ff7a70" stroke="#202039" strokeWidth="4" strokeLinejoin="round" />
                {/* Counter-mirror the glyph so the question mark stays readable. */}
                <g transform={left ? 'translate(614 0) scale(-1 1)' : undefined}>
                    <path d="M296 62c0-8 6-13 13-13 8 0 13 5 13 12 0 12-15 12-15 22" stroke="#202039" strokeWidth="5.5" strokeLinecap="round" /><circle cx="307" cy="96" r="3.5" fill="#202039" />
                </g>
            </g>
            <g className={styles.message}>
                <path d="M308 125h71c20 0 33 13 33 31v23c0 18-13 29-32 29h-77l-26 6 8-18c-5-6-8-13-8-21v-18c0-19 12-32 31-32Z" fill="#98c3f4" stroke="#202039" strokeWidth="4" strokeLinejoin="round" />
                <path d="M306 146h78m-78 19h78m-78 19h57" stroke="#202039" strokeWidth="6" strokeLinecap="round" />
            </g>
        </g>
    </svg>;
}
