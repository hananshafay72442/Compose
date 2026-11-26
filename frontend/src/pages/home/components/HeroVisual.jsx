import { useEffect, useId, useRef, useState } from 'react';
import styles from './Hero.module.css';

const clamp = (value) => Math.max(-1, Math.min(1, value));

const heroTools = [
    { key: 'board', title: 'Visual Board', detail: 'Pin references and decisions where the team can see them.' },
    { key: 'video', title: 'Video Workbench', detail: 'Leave feedback at the exact moment in a shared video.' },
    { key: 'discussion', title: 'Group conversations', detail: 'Keep questions and next steps with the project.' },
];

export default function HeroVisual() {
    const visual = useRef(null);
    const blob = useRef(null);
    const scene = useRef(null);
    const id = useId();
    const [active, setActive] = useState(null);

    useEffect(() => {
        const layer = visual.current;
        const backdrop = blob.current;
        const artwork = scene.current;
        const hero = layer.closest('section');
        const reduced = matchMedia('(prefers-reduced-motion: reduce)');
        const current = { x: 0, y: 0 };
        const target = { x: 0, y: 0 };
        let frame = 0;
        let lastFrame = 0;
        let pointer;
        let inView = true;

        function draw(time) {
            frame = 0;
            if (pointer) {
                const rect = hero.getBoundingClientRect();
                const range = pointer.pointerType === 'touch' ? 8 : 19;
                target.x = range * clamp(2 * (pointer.clientX - rect.left) / rect.width - 1);
                target.y = range * clamp(2 * (pointer.clientY - rect.top) / rect.height - 1);
                pointer = undefined;
            }

            const elapsed = lastFrame ? Math.min(time - lastFrame, 34) : 16;
            const easing = 1 - Math.exp(-elapsed / 110);
            current.x += (target.x - current.x) * easing;
            current.y += (target.y - current.y) * easing;
            const settled = Math.abs(target.x - current.x) + Math.abs(target.y - current.y) < .15;
            if (settled) Object.assign(current, target);
            backdrop.style.translate = `${current.x.toFixed(2)}px ${current.y.toFixed(2)}px`;
            artwork.style.translate = `${(current.x * .24).toFixed(2)}px ${(current.y * .24).toFixed(2)}px`;
            layer.style.setProperty('--hero-tilt-x', `${(-current.y * .065).toFixed(3)}deg`);
            layer.style.setProperty('--hero-tilt-y', `${(current.x * .065).toFixed(3)}deg`);
            layer.style.setProperty('--hero-tilt-z', `${(current.x * .018).toFixed(3)}deg`);
            lastFrame = settled ? 0 : time;
            if (!settled) frame = requestAnimationFrame(draw);
        }

        function move(event) {
            if (reduced.matches || layer.dataset.offscreen === 'true' || (event.pointerType === 'touch' && !event.buttons)) return;
            pointer = event;
            if (!frame) frame = requestAnimationFrame(draw);
        }

        function release() {
            pointer = undefined;
            target.x = 0;
            target.y = 0;
            if (!frame && (current.x || current.y)) frame = requestAnimationFrame(draw);
        }

        function finishTouch(event) {
            if (event.pointerType !== 'mouse') release();
        }

        function reset() {
            cancelAnimationFrame(frame);
            frame = 0;
            lastFrame = 0;
            pointer = undefined;
            Object.assign(current, { x: 0, y: 0 });
            Object.assign(target, current);
            backdrop.style.removeProperty('translate');
            artwork.style.removeProperty('translate');
            for (const axis of ['x', 'y', 'z']) layer.style.removeProperty(`--hero-tilt-${axis}`);
        }

        function updateVisibility() {
            const paused = !inView || document.hidden;
            layer.dataset.offscreen = String(paused);
            if (paused) reset();
        }

        const visibility = new IntersectionObserver(([entry]) => {
            inView = entry.isIntersecting;
            updateVisibility();
        });
        visibility.observe(layer);
        updateVisibility();
        document.addEventListener('visibilitychange', updateVisibility);
        hero.addEventListener('pointermove', move, { passive: true });
        hero.addEventListener('pointerdown', move, { passive: true });
        hero.addEventListener('pointerleave', release);
        hero.addEventListener('pointerup', finishTouch);
        hero.addEventListener('pointercancel', release);
        reduced.addEventListener('change', reset);

        return () => {
            visibility.disconnect();
            document.removeEventListener('visibilitychange', updateVisibility);
            hero.removeEventListener('pointermove', move);
            hero.removeEventListener('pointerdown', move);
            hero.removeEventListener('pointerleave', release);
            hero.removeEventListener('pointerup', finishTouch);
            hero.removeEventListener('pointercancel', release);
            reduced.removeEventListener('change', reset);
            reset();
        };
    }, []);

    return (
        <div className={styles.visual} ref={visual} data-active-tool={active}
            onKeyDown={event => { if (event.key === 'Escape') setActive(null); }}>
            <div className={styles.blob} ref={blob} aria-hidden="true" />
            <svg className={styles.scene} ref={scene} viewBox="0 0 640 510" fill="none" aria-hidden="true">
                <defs>
                    <linearGradient id={`${id}-desk`} x1="96" y1="383" x2="549" y2="453" gradientUnits="userSpaceOnUse">
                        <stop stopColor="var(--surface)" />
                        <stop offset="1" stopColor="var(--hero-paper-shadow)" />
                    </linearGradient>
                    <linearGradient id={`${id}-sweater`} x1="130" y1="240" x2="222" y2="374" gradientUnits="userSpaceOnUse">
                        <stop stopColor="var(--brand-top)" />
                        <stop offset="1" stopColor="var(--brand-spine)" />
                    </linearGradient>
                    <linearGradient id={`${id}-laptop`} x1="309" y1="299" x2="426" y2="393" gradientUnits="userSpaceOnUse">
                        <stop stopColor="var(--hero-device)" />
                        <stop offset="1" stopColor="var(--hero-device-shade)" />
                    </linearGradient>
                    <pattern id={`${id}-dots`} width="9" height="9" patternUnits="userSpaceOnUse">
                        <circle cx="2" cy="2" r="1" fill="var(--accent)" opacity=".24" />
                    </pattern>
                </defs>

                <path d="M78 348a242 242 0 0 1 460-127m28 50a242 242 0 0 1-5 98"
                    stroke="var(--hero-line)" strokeDasharray="3 7" strokeLinecap="round" />
                <path d="M60 226h60v-58H60zm471 111h61v-73h-61z" fill={`url(#${id}-dots)`} />
                <g opacity=".72" stroke="var(--accent)" strokeWidth="1.4" strokeLinecap="round">
                    <path d="M123 120v18m-9-9h18m401 68v17m-8.5-8.5h17m-53-102v12m-6-6h12" />
                    <circle cx="95" cy="287" r="3" fill="var(--accent)" />
                    <circle cx="552" cy="247" r="3" fill="var(--accent)" />
                </g>

                {/* A project board in the background connects the two collaborators. */}
                <g className={styles.board}>
                    <rect x="244" y="72" width="170" height="118" rx="16" fill="var(--hero-paper-shadow)" />
                    <rect x="239" y="67" width="170" height="118" rx="15" fill="var(--surface)" stroke="var(--hero-line)" />
                    <path d="M239 94h170" stroke="var(--hero-line)" />
                    <circle cx="253" cy="81" r="2" fill="var(--accent)" />
                    <circle cx="261" cy="81" r="2" fill="var(--accent)" opacity=".55" />
                    <circle cx="269" cy="81" r="2" fill="var(--accent)" opacity=".3" />
                    <path className={styles.boardPath} d="M291 124c26-4 20 36 45 31s13-37 39-35" stroke="var(--accent)"
                        strokeWidth="1.3" strokeDasharray="2 4" strokeLinecap="round" opacity=".62" />
                    <g transform="rotate(-7 274 125)">
                        <rect x="255" y="106" width="39" height="37" rx="5" fill="var(--accent-soft)" />
                        <path d="M264 118h19m-19 7h13m-13 7h16" stroke="var(--accent-strong)" strokeLinecap="round" opacity=".55" />
                        <circle cx="274" cy="106" r="2.5" fill="var(--accent)" />
                    </g>
                    <g>
                        <rect x="310" y="144" width="46" height="25" rx="5" fill="var(--hero-memo)" />
                        <path d="m318 156 3 3 5-6m6 3h15" stroke="var(--hero-memo-ink)" strokeWidth="1.4"
                            strokeLinecap="round" strokeLinejoin="round" />
                    </g>
                    <g transform="rotate(9 379 122)">
                        <rect x="363" y="104" width="31" height="35" rx="5" fill="var(--hero-memo-warm)" />
                        <path d="M370 117h17m-17 7h12" stroke="var(--hero-warm-ink)" strokeLinecap="round" opacity=".7" />
                        <circle cx="379" cy="104" r="2.5" fill="var(--hero-warm-ink)" />
                    </g>
                </g>

                <ellipse cx="323" cy="435" rx="254" ry="22" fill="var(--hero-line)" opacity=".37" />

                {/* Student with an open notebook. */}
                <path d="M115 388l6-81c2-34 21-57 56-63l24-2c31 1 56 19 65 45l26 87-46 14Z"
                    fill={`url(#${id}-sweater)`} stroke="var(--hero-sleeve-line)" strokeWidth="1.2" strokeLinejoin="round" />
                <path d="m168 218-3 27c6 16 36 25 50 7l-7-32Z" fill="#a76b55" />
                <path d="m168 226-1 11c12 12 27 15 43 8l-2-15Z" fill="#8d5648" opacity=".28" />
                <path d="M166 243c4 13 36 25 48 10l8-9c9 5 16 12 18 19-17 2-27 14-43 13-17-2-30-14-45-15 1-7 6-14 14-18Z"
                    fill="var(--hero-sleeve-line)" />
                <path d="M155 254c13 3 26 15 42 16 14 1 29-11 40-12m-48 16-2 22m24-23 5 19"
                    stroke="var(--brand-base)" strokeOpacity=".8" strokeWidth="1.6" strokeLinecap="round" />
                <path d="M140 178c2-27 27-47 53-42 26 5 33 23 36 45 0 5 0 9 1 12 1 3 4 5 3 7-.5 1-2 1.5-4 1.5l-1 15.5c-1 9-8 16-16 19l-12 4c-10 1-24-6-36-18-13-11-24-25-24-44Z"
                    fill="#d49b7c" />
                <path d="M163 220c11 10 24 16 35 16 13-1 22-7 29-15-3 8-8 13-14 15l-13 4c-11 1-25-6-37-20Z" fill="#b97d63" opacity=".5" />
                <path d="M150 206c-12-6-18-16-21-27-6-22 5-43 23-53 11-13 34-17 55-10 10 3 18 7 27 6-1 16-8 25-21 27-10 2-22-2-34-5-3 13-10 23-20 28l-1 17-6 18Z"
                    fill="#26243b" />
                <path d="M137 163c4-16 17-27 31-32m11-5c17-3 32 6 46 4m-84 44c3-12 10-20 18-26"
                    stroke="#655571" strokeWidth="1.8" strokeLinecap="round" />
                <path d="M156 183c-12-6-14 11-3 17l8 3" fill="#d49b7c" />
                <path d="M153 188c3-1 6 1 7 5" stroke="#9b6252" strokeWidth="1.3" strokeLinecap="round" />
                <path d="M201 176c6-3 12-3 17-1m-10 40c5 2 11 1 15-1" stroke="#65413d"
                    strokeWidth="1.8" strokeLinecap="round" />
                <path d="M227 196c-1 2-.5 4 1.5 4.5" stroke="#9f6651" strokeOpacity=".4" strokeWidth="1" strokeLinecap="round" />
                <path className={styles.leftEye} d="M213 186v2" stroke="#26243b" strokeWidth="2.7" strokeLinecap="round" />
                <path d="m159 183 41-2m1 0 24-1-1 10c-.5 5-4 7-11 7-7 0-11-2-11-7Z"
                    stroke="#373044" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" />
                <path d="m205 183 6-.3" stroke="#fff5e9" strokeOpacity=".55" strokeWidth="1.1" strokeLinecap="round" />
                <path d="M239 276c3 13 7 56 12 77" stroke="#17152a" strokeOpacity=".27" strokeWidth="2" strokeLinecap="round" />
                <path d="m178 286 4 20m43-24 5 20m-47 55 12 5" stroke="var(--brand-base)" strokeOpacity=".35" strokeWidth="1.2" strokeLinecap="round" />

                {/* Teammate leaning in to review the project. */}
                <path d="M394 385l7-80c3-30 21-53 49-59l33-2c31 1 57 24 62 56l14 87Z"
                    fill="var(--hero-shirt)" stroke="var(--hero-shirt-detail)" strokeOpacity=".55" strokeWidth="1.1" />
                <path d="m454 221-9 27c1 13 23 25 41 3l-5-31Z" fill="#9b6249" />
                <path d="m452 230-3 9c9 10 21 11 34 3l-2-12Z" fill="#784735" opacity=".26" />
                <path d="M444 249c8 15 24 18 38 8" stroke="var(--hero-shirt-detail)" strokeWidth="2.3" strokeLinecap="round" />
                <path d="M443 253c9 16 25 19 41 8" stroke="var(--hero-shirt-detail)" strokeOpacity=".35" strokeWidth="1" strokeLinecap="round" />
                <path d="M475 284h22v13c-6 7-16 7-22 0Z" stroke="var(--hero-shirt-detail)"
                    strokeWidth="1.5" strokeLinejoin="round" opacity=".65" />
                <path d="M419 178c5-29 32-49 58-34 19 10 24 29 16 56-8 26-29 40-48 38-13-1-21-16-25-28-1-3-1-5-2-8-2 0-4-1-4-3s3-5 4-8c0-4 0-9 1-13Z" fill="#be8965" />
                <path d="M426 221c7 10 13 14 22 14 15 1 29-9 39-24-10 19-25 29-42 27-7-1-13-7-19-17Z" fill="#a97151" opacity=".45" />
                <path d="M481 194c-3-15-7-30-16-36-13 6-39 10-48 0-6-7-4-16 2-22-1-8 5-17 15-18 7-8 19-8 26-3 10-5 23 1 26 7 23 5 28 33 16 50-3 12-11 27-19 30Z" fill="#332b30" />
                <path d="M425 145c7 7 22 6 32 1m13-19c11-2 21 6 23 13" stroke="#6f5553" strokeWidth="1.7" strokeLinecap="round" />
                <path d="M481 186c15-8 17 11 5 16l-6 2" fill="#be8965" />
                <path d="M486 190c-3-1-6 1-7 5" stroke="#8c523c" strokeWidth="1.3" strokeLinecap="round" />
                <path d="M425 178c5-2 10-1 14 1m-12 34c4 2 8 2 12-1" stroke="#654035" strokeWidth="1.7" strokeLinecap="round" />
                <path d="M421 196c-1.5 2-2 4 0 4.5" stroke="#8f583f" strokeOpacity=".4" strokeWidth="1" strokeLinecap="round" />
                <path className={styles.rightEye} d="M431 188v2" stroke="#332b30" strokeWidth="2.7" strokeLinecap="round" />

                {/* Tabletop and the objects shared between them. */}
                <path d="M107 378h437l49 36c6 5 2 12-7 12H62c-9 0-13-7-7-12Z"
                    fill="var(--hero-paper-shadow)" stroke="var(--hero-line)" />
                <path d="M107 371h437l49 36c6 5 2 12-7 12H62c-9 0-13-7-7-12Z"
                    fill={`url(#${id}-desk)`} stroke="var(--hero-line)" />

                <ellipse cx="253" cy="411" rx="77" ry="5" fill="var(--hero-line)" opacity=".16" />
                <path d="M194 387c27-7 53-5 77 1 15-7 33-10 52-8l-18 32c-15-1-26 1-36 4-25-6-52-7-89-4Z"
                    fill="var(--hero-device-edge)" stroke="var(--hero-line)" strokeLinejoin="round" />
                <path d="M195 383c27-7 53-5 77 1 15-7 33-10 52-8l-19 32c-15-1-26 1-36 4-25-6-51-7-88-4Z"
                    fill="var(--surface)" stroke="var(--hero-line)" strokeLinejoin="round" />
                <path d="m272 384-3 28m-84-7c35-3 61-1 82 4m7-1c9-3 17-4 29-3" stroke="var(--hero-line)" strokeLinecap="round" />
                <path className={styles.notebookLines} d="m195 398c17-2 35-1 53 2m-49-7c14-1 28 0 40 2m40 2c7-3 15-4 24-4m-22-3c7-2 14-3 22-3"
                    stroke="var(--hero-line)" strokeWidth="1.1" strokeLinecap="round" />

                <path d="M136 281c-16 5-26 21-25 36l5 31c3 16 15 32 30 35l75 11 7-22-60-16-4-53"
                    fill={`url(#${id}-sweater)`} stroke="var(--hero-sleeve-line)" strokeWidth="1.3" strokeLinejoin="round" />
                <path d="m214 369 14 3-7 22-14-2Z" fill="var(--hero-sleeve-line)" />
                <g className={styles.writingHand}>
                    <path d="M224 374c7-1 12 0 18 4l10 6c3 2 2 5-1 5l-10-3 4 4c2 3 0 5-3 4l-12-4-11-1Z" fill="#d49b7c" />
                    <g>
                        <path d="m225 389 22-35" stroke="var(--hero-device-outline)" strokeWidth="3.9" strokeLinecap="round" />
                        <path d="m226 387 20-32" stroke="var(--hero-pencil)" strokeWidth="2.5" strokeLinecap="round" />
                        <path d="m224 388-3 6 5-3Z" fill="#d4ab83" />
                        <path d="m221 394 2-1" stroke="#373044" strokeWidth="1.2" strokeLinecap="round" />
                        <path d="m244 358 2-3" stroke="var(--hero-device-edge)" strokeWidth="3.3" strokeLinecap="round" />
                    </g>
                    <path d="M227 377c3-1 7 0 10 3l4 3" stroke="#d49b7c" strokeWidth="5.2" strokeLinecap="round" />
                    <path d="m235 384 6 3m-8 1 6 3" stroke="#ac7058" strokeWidth="1" strokeLinecap="round" />
                </g>

                <path d="M507 276c19 3 34 18 38 35l6 32c4 16-7 35-23 39l-70 12-6-22 56-18-10-42"
                    fill="var(--hero-shirt)" stroke="var(--hero-shirt-detail)" strokeWidth="1.4" strokeLinejoin="round" />
                <path d="m459 371 5 21m-2-24 6 23m66-55-8 9m10-1-5 7" stroke="var(--hero-shirt-detail)" strokeWidth="1.1" strokeOpacity=".55" strokeLinecap="round" />
                <path d="M460 373c-6-2-13-3-19 0l-14 9c-4 3-2 7 2 6l12-4-7 5c-3 3 0 6 4 4l9-4 12-1Z" fill="#be8965" />

                <g strokeLinejoin="round">
                    <ellipse cx="140" cy="397" rx="34" ry="2.5" fill="var(--hero-line)" opacity=".2" />
                    <path d="m110 385 12-4h40c4 0 6 2 6 5v7c0 2-2 3-5 3h-42l-11-3Z" fill="var(--hero-memo-ink)" />
                    <path d="M122 385h40c2 0 3 1 3 3v2c0 2-1 3-3 3h-40Z" fill="var(--hero-memo)" />
                    <path d="m123 388 38 .3m-38 2 36 .3" stroke="var(--hero-memo-ink)" strokeOpacity=".3" strokeWidth=".7" />
                    <path d="M121 385v10" stroke="var(--hero-memo)" strokeOpacity=".4" />
                    <path d="m106 377 11-4h40c3 0 5 2 5 4v7c0 2-2 3-4 3h-42l-10-3Z" fill="var(--brand-spine)" />
                    <path d="M117 377h40c2 0 3 1 3 3v1c0 2-1 3-3 3h-40Z" fill="var(--hero-paper-shadow)" />
                    <path d="m119 380 37 .3m-37 1.7 36 .3" stroke="var(--hero-device-outline)" strokeOpacity=".3" strokeWidth=".7" />
                    <path d="M116 377v9" stroke="var(--brand-base)" strokeOpacity=".6" />
                    <path d="m143 384 1 8 3-2 3 2-1-8Z" fill="var(--accent)" />
                </g>

                <ellipse cx="516" cy="402" rx="16" ry="2.5" fill="var(--hero-line)" opacity=".22" />
                <path d="M523 379c12-3 14 10 2 13" stroke="var(--hero-memo-ink)" strokeWidth="3" />
                <path d="m502 377 3 21a4 4 0 0 0 4 3h11a4 4 0 0 0 4-3l2-21Z" fill="var(--hero-memo)" stroke="var(--hero-memo-ink)" />
                <ellipse cx="514" cy="377" rx="12" ry="3" fill="var(--surface)" stroke="var(--hero-memo-ink)" />
                <path d="M507 378c4-1 10-1 14 0" stroke="var(--hero-memo-ink)" strokeWidth="1.1" strokeOpacity=".55" strokeLinecap="round" />
                <path d="m508 382 2 13" stroke="var(--surface)" strokeOpacity=".65" strokeWidth="1.3" strokeLinecap="round" />
                <path className={styles.steam} d="M512 369c-7-6 6-8 2-17m5 17c-5-5 5-7 4-12"
                    stroke="var(--hero-memo-ink)" strokeWidth="1.3" strokeLinecap="round" />

                <g strokeLinejoin="round">
                    <ellipse cx="367" cy="405" rx="95" ry="4" fill="var(--hero-device-outline)" opacity=".18" />
                    <path d="M302 390h147l10 8v4c0 2-2 3-5 3H299c-3 0-5-1-5-4v-3Z"
                        fill="var(--hero-device-edge)" stroke="var(--hero-device-outline)" />
                    <path d="M302 390h147l10 8H294Z" fill="var(--hero-device)" stroke="var(--hero-device-outline)" />
                    <path d="M292 315c-1-6 3-11 9-11l127-3c6 0 10 4 11 10l12 81-5 3H302Z"
                        fill="var(--hero-device-edge)" stroke="var(--hero-device-outline)" />
                    <path d="M287 315c-1-6 3-10 9-10l128-3c6 0 10 4 11 10l12 82H301Z"
                        fill={`url(#${id}-laptop)`} stroke="var(--hero-device-outline)" strokeWidth="1.6" />
                    <path d="M295 320c-1-5 1-8 6-8l120-3c5 0 7 3 8 8l10 71H306" stroke="var(--hero-device-highlight)"
                        strokeWidth="1.2" strokeLinecap="round" />
                    <path d="M302 394h144v2H302Z" fill="var(--hero-device-outline)" fillOpacity=".65" />
                    <path d="m359 398 2 2h26l2-2" stroke="var(--hero-device-outline)"
                        strokeWidth="1.2" strokeLinecap="round" />
                    <path d="M300 401h52m40 0h45" stroke="var(--hero-device-highlight)" strokeWidth="1" strokeLinecap="round" />
                    <path d="M444 402h4m4 0h3" stroke="var(--hero-device-outline)" strokeWidth="1.5" strokeLinecap="round" />
                    {/* The same folded C as the navbar, scaled to fit the lid. */}
                    <g transform="translate(352 335) rotate(-2) scale(.28)">
                        <g className={styles.laptopMark}>
                            <path d="M10 30 31 9Q33 7 36 7H69Q73 7 76 10L91 24Q92 25 91 26L78 39Q77 40 76 39L65 28H44L29 44Z" fill="var(--brand-top)" />
                            <path d="M8 33 27 47V57L8 76Q7 75 7 72V37Q7 35 8 33Z" fill="var(--hero-device-mark)" />
                            <path d="M10 79 29 60 44 74H65L77 62Q78 61 79 62L92 75Q93 76 92 77L76 92Q73 95 69 95H36Q33 95 30 92Z" fill="var(--brand-base)" />
                        </g>
                    </g>
                </g>
            </svg>
            {heroTools.map(({ key, title, detail }) => (
                <div className={styles.hotspot} key={key} data-tool={key} data-open={active === key}>
                    <button type="button" aria-label={title} aria-expanded={active === key} aria-controls={`${id}-${key}`}
                        onClick={() => setActive(current => current === key ? null : key)}>
                        <span aria-hidden="true">+</span>
                    </button>
                    <div className={styles.hotspotInfo} id={`${id}-${key}`} hidden={active !== key}>
                        <strong>{title}</strong>
                        <p>{detail}</p>
                    </div>
                </div>
            ))}
        </div>
    );
}
