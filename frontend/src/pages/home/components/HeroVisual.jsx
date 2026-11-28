import { useEffect, useId, useRef, useState } from 'react';
import HeroPeople from './HeroPeople';
import styles from './Hero.module.css';

const heroTools = [
    { key: 'board', title: 'Visual Board', detail: 'Pin references and decisions where the team can see them.' },
    { key: 'video', title: 'Video Workbench', detail: 'Leave feedback at the exact moment in a shared video.' },
    { key: 'discussion', title: 'Group conversations', detail: 'Keep questions and next steps with the project.' },
];

const routes = [
    'M85 111C39 136 45 214 94 234S147 258 157 278',
    'M384 97C417 50 485 37 525 67S545 103 527 133',
    'M361 374C403 420 513 442 557 392S562 351 544 342',
];

function HeroScene({ active, selection, sceneId }) {
    return (
        <svg className={styles.scene} viewBox="0 0 640 456" fill="none" aria-hidden="true" focusable="false">
            <defs>
                <linearGradient id={`${sceneId}-paper`} x1="0" y1="0" x2="1" y2="1">
                    <stop stopColor="var(--surface)" />
                    <stop offset="1" stopColor="var(--hero-paper-edge)" />
                </linearGradient>
                <pattern id={`${sceneId}-dots`} width="8" height="8" patternUnits="userSpaceOnUse">
                    <circle cx="2" cy="2" r=".85" fill="var(--hero-ink)" opacity=".26" />
                </pattern>
            </defs>

            <g className={styles.orbit} style={{ transformOrigin: '320px 221px' }}>
                <path d="M96 151C111 52 252 22 400 44c147 22 205 112 182 220-23 104-144 156-290 141C149 391 66 325 73 240c2-29 15-44 23-89Z"
                    fill="var(--hero-orbit)" stroke="var(--hero-line)" />
                <path d="M72 272c-1 87 97 151 234 151 153 0 266-74 276-159" stroke="var(--hero-line)" />
                <ellipse cx="321" cy="223" rx="255" ry="140" transform="rotate(-23 321 223)"
                    stroke="var(--hero-line)" strokeDasharray="2 7" />
                <path d="M139 252h67v67h-67zm330-198h51v47h-51z" fill={`url(#${sceneId}-dots)`} />
                <path d="M111 286v16m-8-8h16m413-26v14m-7-7h14M268 62v12m-6-6h12" stroke="var(--hero-ink)" strokeLinecap="round" opacity=".7" />
                <circle cx="382" cy="380" r="5" fill="var(--hero-warm)" stroke="var(--hero-ink)" />
                <circle cx="570" cy="306" r="4" fill="var(--brand-base)" />
                <circle cx="87" cy="217" r="3" fill="var(--brand-base)" />
            </g>

            <g className={styles.connections}>
                {routes.map((d, i) => <path key={d} d={d} data-current={i === active} />)}
                {selection > 0 && <path key={selection} className={styles.trace} d={routes[active]} pathLength="1" />}
            </g>

            <HeroPeople key={selection} />

            <g className={styles.tile} data-tool="board" transform="translate(47 50) scale(.75) rotate(-9 85 59)">
                <g className={styles.tileMotion}>
                    <rect x="1" y="7" width="170" height="118" rx="12" fill="var(--hero-shadow)" />
                    <rect width="170" height="118" rx="12" fill={`url(#${sceneId}-paper)`} className={styles.tileBorder} />
                    <path d="M0 26h170" stroke="var(--hero-line)" />
                    <path d="M13 13h2m5 0h2m5 0h2" stroke="var(--hero-ink)" strokeWidth="3" strokeLinecap="round" />
                    <path d="M44 62c24 0 28 18 45 12s19-19 39-19" stroke="var(--hero-ink)" strokeDasharray="2 4" />
                    <g transform="rotate(-8 44 63)">
                        <rect x="20" y="43" width="46" height="43" rx="4" fill="var(--hero-note)" />
                        <path d="M29 57h27m-27 8h20m-20 8h23" stroke="var(--hero-ink)" strokeWidth="1.6" strokeLinecap="round" />
                    </g>
                    <g className={styles.looseNote} key={active === 0 ? selection : 0}>
                        <g transform="rotate(9 128 60)">
                            <rect x="106" y="36" width="44" height="46" rx="4" fill="var(--hero-warm)" />
                            <path d="M115 51h25m-25 8h20m-20 8h13" stroke="#634622" strokeWidth="1.6" strokeLinecap="round" />
                        </g>
                    </g>
                    <rect x="73" y="75" width="32" height="24" rx="5" fill="var(--hero-mint)" />
                    <path d="m83 87 4 4 7-8" stroke="#20564b" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </g>
            </g>

            <g className={styles.tile} data-tool="video" transform="translate(454 72) scale(.79) rotate(9 80 61)">
                <g className={styles.tileMotion}>
                    <rect x="1" y="7" width="160" height="123" rx="12" fill="var(--hero-shadow)" />
                    <rect width="160" height="123" rx="12" fill={`url(#${sceneId}-paper)`} className={styles.tileBorder} />
                    <rect x="10" y="10" width="140" height="81" rx="7" fill="var(--hero-deep)" />
                    <path d="M117 10h26a7 7 0 0 1 7 7v67a7 7 0 0 1-7 7H37Z" fill="var(--brand-top)" opacity=".5" />
                    <path d="M23 22h12m-12 0v10m112 47h-12m12 0V69" stroke="white" opacity=".56" strokeLinecap="round" />
                    <circle cx="80" cy="51" r="16" fill="#fffaf3" />
                    <path d="m77 45 9 6-9 6Z" fill="var(--hero-deep)" />
                    <path d="M16 106h128" stroke="var(--hero-line)" strokeWidth="3" strokeLinecap="round" />
                    <path className={styles.playProgress} key={active === 1 ? selection : 0}
                        d="M16 106h128" pathLength="1" stroke="var(--hero-ink)" strokeWidth="3" strokeLinecap="round" />
                </g>
            </g>

            <g className={styles.tile} data-tool="discussion" transform="translate(450 306) scale(.79) rotate(-8 87 46)">
                <g className={styles.tileMotion}>
                    <rect x="1" y="6" width="174" height="93" rx="12" fill="var(--hero-shadow)" />
                    <rect width="174" height="93" rx="12" fill={`url(#${sceneId}-paper)`} className={styles.tileBorder} />
                    <circle cx="24" cy="26" r="9" fill="var(--hero-mint)" />
                    <path d="M46 14h87a6 6 0 0 1 6 6v13a6 6 0 0 1-6 6H43l-6 4V20a6 6 0 0 1 6-6Z" fill="var(--hero-note)" />
                    <path d="M49 23h75m-75 7h46" stroke="var(--hero-ink)" strokeWidth="1.6" strokeLinecap="round" />
                    <g className={styles.reply} key={active === 2 ? selection : 0}>
                        <circle cx="150" cy="65" r="9" fill="var(--hero-warm)" />
                        <path d="M48 53h80a6 6 0 0 1 6 6v23l-6-5H48a6 6 0 0 1-6-6V59a6 6 0 0 1 6-6Z" fill="var(--hero-mint)" />
                        <path d="M54 62h65m-65 7h40" stroke="#20564b" strokeWidth="1.6" strokeLinecap="round" />
                    </g>
                </g>
            </g>
        </svg>
    );
}

function useHeroMotion() {
    const art = useRef(null);
    useEffect(() => {
        const element = art.current;
        const hero = element.closest('section');
        const motion = matchMedia('(prefers-reduced-motion: reduce)');
        let frame = 0;

        function clearTilt() {
            cancelAnimationFrame(frame);
            frame = 0;
            element.style.removeProperty('--tilt-x');
            element.style.removeProperty('--tilt-y');
            hero.style.removeProperty('--field-x');
            hero.style.removeProperty('--field-y');
        }

        function followPointer(event) {
            if (motion.matches || event.pointerType !== 'mouse' || element.dataset.offscreen === 'true') return;
            cancelAnimationFrame(frame);
            const { clientX, clientY } = event;
            frame = requestAnimationFrame(() => {
                frame = 0;
                const { left, top, width, height } = hero.getBoundingClientRect();
                const x = 2 * (clientX - left) / width - 1;
                const y = 2 * (clientY - top) / height - 1;
                element.style.setProperty('--tilt-x', `${-2.8 * y}deg`);
                element.style.setProperty('--tilt-y', `${3.8 * x}deg`);
                hero.style.setProperty('--field-x', `${22 * x}px`);
                hero.style.setProperty('--field-y', `${16 * y}px`);
            });
        }

        let inView = true;
        function updateVisibility() {
            const offscreen = !inView || document.hidden;
            element.dataset.offscreen = String(offscreen);
            if (offscreen) clearTilt();
        }
        const observer = 'IntersectionObserver' in window ? new IntersectionObserver(([entry]) => {
            inView = entry.isIntersecting;
            updateVisibility();
        }) : null;
        observer?.observe(element);
        hero.addEventListener('pointermove', followPointer, { passive: true });
        hero.addEventListener('pointerleave', clearTilt);
        document.addEventListener('visibilitychange', updateVisibility);
        motion.addEventListener('change', clearTilt);
        updateVisibility();

        return () => {
            observer?.disconnect();
            hero.removeEventListener('pointermove', followPointer);
            hero.removeEventListener('pointerleave', clearTilt);
            document.removeEventListener('visibilitychange', updateVisibility);
            motion.removeEventListener('change', clearTilt);
            clearTilt();
        };
    }, []);
    return art;
}

export default function HeroVisual() {
    const art = useHeroMotion();
    const sceneId = useId();
    const [preview, setPreview] = useState({ index: 0, selection: 0 });
    const { index, selection } = preview;

    return (
        <div className={styles.visual}>
            <div className={styles.art} ref={art} data-active={heroTools[index].key} data-interacted={selection > 0}>
                <HeroScene active={index} selection={selection} sceneId={sceneId} />
                <div role="group" aria-label="Explore the room tools">
                    {heroTools.map(({ key, title }, i) => (
                        <button key={key} className={styles.hotspot} data-tool={key} type="button"
                            aria-label={title} aria-pressed={i === index} aria-controls={`${sceneId}-caption`}
                            onClick={() => setPreview(current => ({ index: i, selection: current.selection + 1 }))}>
                            <span aria-hidden="true">
                                {i === index
                                    ? <svg viewBox="0 0 16 16"><path d="m4 8 2.8 2.8L12 5" /></svg>
                                    : <svg viewBox="0 0 16 16"><path d="M4 8h8M8 4v8" /></svg>}
                            </span>
                        </button>
                    ))}
                </div>
            </div>
            <div id={`${sceneId}-caption`} className={styles.heroCaption} aria-live="polite">
                {heroTools.map(({ key, title, detail }, i) => (
                    <div key={i === index ? `${key}-${selection}` : key} className={styles.captionItem}
                        data-current={i === index} aria-hidden={i !== index}>
                        <strong>{title}</strong><span>{detail}</span>
                    </div>
                ))}
            </div>
        </div>
    );
}
