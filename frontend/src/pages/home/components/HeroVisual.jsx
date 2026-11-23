import { useEffect, useId, useRef } from 'react';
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
            <svg className={styles.scene} viewBox="0 0 640 510" fill="none">
                <defs>
                    <linearGradient id={`${id}-desk`} x1="96" y1="383" x2="549" y2="453" gradientUnits="userSpaceOnUse">
                        <stop stopColor="var(--surface)" />
                        <stop offset="1" stopColor="var(--hero-paper-shadow)" />
                    </linearGradient>
                    <linearGradient id={`${id}-sweater`} x1="130" y1="240" x2="222" y2="374" gradientUnits="userSpaceOnUse">
                        <stop stopColor="var(--brand-top)" />
                        <stop offset="1" stopColor="var(--brand-spine)" />
                    </linearGradient>
                    <linearGradient id={`${id}-laptop`} x1="306" y1="297" x2="413" y2="396" gradientUnits="userSpaceOnUse">
                        <stop stopColor="var(--hero-device)" />
                        <stop offset="1" stopColor="var(--hero-device-edge)" />
                    </linearGradient>
                    <pattern id={`${id}-dots`} width="9" height="9" patternUnits="userSpaceOnUse">
                        <circle cx="2" cy="2" r="1" fill="var(--accent)" opacity=".24" />
                    </pattern>
                </defs>

                <path d="M78 348a242 242 0 0 1 460-127m28 50a242 242 0 0 1-5 98"
                    stroke="var(--hero-line)" strokeDasharray="3 7" strokeLinecap="round" />
                <path d="M60 226h60v-58H60zm471 111h61v-73h-61z" fill={`url(#${id}-dots)`} />
                <g className={styles.sparkles} stroke="var(--accent)" strokeWidth="1.4" strokeLinecap="round">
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
                    <path d="M291 124c26-4 20 36 45 31s13-37 39-35" stroke="var(--accent)"
                        strokeWidth="1.3" strokeDasharray="2 4" strokeLinecap="round" opacity=".62" />
                    <g transform="rotate(-7 274 125)">
                        <rect x="255" y="106" width="39" height="37" rx="5" fill="var(--accent-soft)" />
                        <path d="M264 118h19m-19 7h13m-13 7h16" stroke="var(--accent-strong)" strokeLinecap="round" opacity=".55" />
                        <circle cx="274" cy="106" r="2.5" fill="var(--accent)" />
                    </g>
                    <g className={styles.boardNote}>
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
                <path d="M149 193c-25 12-28 35-20 49-10 6-22 4-29-2 7-6 8-20 8-34 2-20 19-29 41-21Z"
                    fill="#26243b" />
                <path d="M115 388l6-81c2-34 21-57 56-63l24-2c31 1 56 19 65 45l26 87-46 14Z"
                    fill={`url(#${id}-sweater)`} />
                <path d="M169 216v29c4 17 36 26 46 7l-9-32Z" fill="#ae735d" />
                <path d="M167 244c6 14 33 28 49 9" stroke="var(--text-on-accent)" strokeOpacity=".43" strokeWidth="2.3" strokeLinecap="round" />
                <path d="M141 182c-4-30 25-50 54-41 28 8 38 39 33 65-4 23-16 36-33 33-24-4-47-23-54-57Z" fill="#d49b7c" />
                <path d="M225 185c5 7 12 13 11 16-1 2-6 3-10 3" fill="#d49b7c" />
                <path d="M149 209c-9-5-18-14-20-27-10-25 9-54 33-56 13-9 37-7 52 7 9 7 14 16 15 26-18 4-39-3-49-13-4 18-15 31-27 37l2 19Z" fill="#26243b" />
                <path d="M137 165c4-18 17-29 30-30m13 3c11 10 26 15 39 16" stroke="#655571" strokeWidth="1.7" strokeLinecap="round" />
                <path d="M155 185c-12-6-14 11-2 16l8 3" fill="#d49b7c" />
                <path d="M152 190c3-1 6 1 7 5" stroke="#9b6252" strokeWidth="1.3" strokeLinecap="round" />
                <circle cx="155" cy="204" r="3.2" fill="#ffd88b" />
                <path d="M204 178c4-2 9-2 12 0m-8 37c5 2 9 1 12-2" stroke="#65413d"
                    strokeWidth="1.7" strokeLinecap="round" />
                <path className={styles.leftEye} d="M211 187v2" stroke="#26243b" strokeWidth="2.7" strokeLinecap="round" />
                <path d="M239 276c3 13 7 56 12 77" stroke="#17152a" strokeOpacity=".27" strokeWidth="2" strokeLinecap="round" />

                {/* Teammate leaning in to review the project. */}
                <path d="M394 385l7-80c3-30 21-53 49-59l33-2c31 1 57 24 62 56l14 87Z"
                    fill="var(--hero-shirt)" />
                <path d="m454 221-9 27c1 13 23 25 41 3l-5-31Z" fill="#9b6249" />
                <path d="M444 249c8 15 24 18 38 8" stroke="var(--hero-shirt-detail)" strokeWidth="2.3" strokeLinecap="round" />
                <path d="M419 178c5-29 32-49 58-34 19 10 24 29 16 56-8 26-29 40-48 38-21-2-30-34-26-60Z" fill="#be8965" />
                <path d="M422 183c-3 7-13 13-12 16 0 3 6 5 10 4" fill="#be8965" />
                <path d="M481 194c-3-15-7-30-16-36-13 6-39 10-48 0-6-7-4-16 2-22-1-8 5-17 15-18 7-8 19-8 26-3 10-5 23 1 26 7 23 5 28 33 16 50-3 12-11 27-19 30Z" fill="#332b30" />
                <path d="M425 145c7 7 22 6 32 1m13-19c11-2 21 6 23 13" stroke="#6f5553" strokeWidth="1.7" strokeLinecap="round" />
                <path d="M481 186c15-8 17 11 5 16l-6 2" fill="#be8965" />
                <path d="M486 190c-3-1-6 1-7 5" stroke="#8c523c" strokeWidth="1.3" strokeLinecap="round" />
                <path d="M425 178c5-2 10-1 14 1m-12 34c4 2 8 2 12-1" stroke="#654035" strokeWidth="1.7" strokeLinecap="round" />
                <path className={styles.rightEye} d="M431 188v2" stroke="#332b30" strokeWidth="2.7" strokeLinecap="round" />

                {/* Tabletop and the objects shared between them. */}
                <path d="M107 378h437l49 36c6 5 2 12-7 12H62c-9 0-13-7-7-12Z"
                    fill="var(--hero-paper-shadow)" stroke="var(--hero-line)" />
                <path d="M107 371h437l49 36c6 5 2 12-7 12H62c-9 0-13-7-7-12Z"
                    fill={`url(#${id}-desk)`} stroke="var(--hero-line)" />

                <path d="M195 386c29-9 58-4 76 0 15-8 32-8 52-7l-19 28c-15 0-23 1-34 4-20-5-49-7-88-4Z"
                    fill="var(--surface)" stroke="var(--hero-line)" strokeLinejoin="round" />
                <path d="m270 387-3 21m-63-10c13-1 24 0 35 2m40 0c7-3 16-4 25-4" stroke="var(--hero-line)" strokeLinecap="round" />

                <path d="M136 281c-16 5-26 21-25 36l5 31c3 16 15 32 30 35l75 11 7-22-60-16-4-53"
                    fill={`url(#${id}-sweater)`} stroke="var(--hero-sleeve-line)" strokeWidth="1.3" strokeLinejoin="round" />
                <path d="M215 374c7 0 18-1 25 3l15 7c4 3 2 8-2 8l-15-3c5 2 4 7-1 7l-20-5Z" fill="#d49b7c" />
                <g className={styles.pencil}>
                    <path d="m228 373 18-24" stroke="var(--accent-strong)" strokeWidth="4.3" strokeLinecap="round" />
                    <path d="m227 374-2 5 4-4" fill="#44352b" />
                    <path d="M228 372c5 0 9 1 11 4l2 6" stroke="#d49b7c" strokeWidth="5" strokeLinecap="round" />
                </g>

                <path d="M507 276c19 3 34 18 38 35l6 32c4 16-7 35-23 39l-70 12-6-22 56-18-10-42"
                    fill="var(--hero-shirt)" stroke="var(--hero-shirt-detail)" strokeWidth="1.4" strokeLinejoin="round" />
                <path d="M460 373c-6-2-13-3-19 0l-14 9c-4 3-2 7 2 6l12-4-7 5c-3 3 0 6 4 4l9-4 12-1Z" fill="#be8965" />

                <path d="M120 386h42a5 5 0 0 1 0 10h-42l-11-3v-5Z" fill="var(--hero-memo-ink)" />
                <path d="M122 388h40a3 3 0 0 1 0 6h-40Z" fill="var(--hero-memo)" />
                <path d="M115 377h42a4.5 4.5 0 0 1 0 9h-42l-9-2v-5Z" fill="var(--brand-spine)" />
                <path d="M116 379h41a2.5 2.5 0 0 1 0 5h-41Z" fill="var(--hero-paper-shadow)" />

                <path d="M522 378c12-4 17 11 3 14" stroke="var(--hero-memo-ink)" strokeWidth="3" />
                <path d="m502 377 3 21a4 4 0 0 0 4 3h11a4 4 0 0 0 4-3l2-21Z" fill="var(--hero-memo)" stroke="var(--hero-memo-ink)" />
                <ellipse cx="514" cy="377" rx="12" ry="3" fill="var(--surface)" stroke="var(--hero-memo-ink)" />
                <path className={styles.steam} d="M512 369c-7-6 6-8 2-17m5 17c-5-5 5-7 4-12"
                    stroke="var(--hero-memo-ink)" strokeWidth="1.3" strokeLinecap="round" />

                <path d="M307 390h134l17 10a2 2 0 0 1-1 4H305a5 5 0 0 1-5-5v-4Z"
                    fill="var(--hero-device-edge)" stroke="var(--hero-device-outline)" />
                <path d="M291 315a9 9 0 0 1 9-10h124a9 9 0 0 1 9 8l9 80H303Z"
                    fill={`url(#${id}-laptop)`} stroke="var(--hero-device-outline)" strokeWidth="1.7" strokeLinejoin="round" />
                <path d="M299 317a5 5 0 0 1 5-5h117" stroke="var(--surface)" strokeWidth="1.8" strokeLinecap="round" opacity=".57" />
                <path d="M378 344a12 12 0 1 0 0 15" stroke="var(--accent-strong)" strokeWidth="3.3" strokeLinecap="round" />
                <path d="m375 343 4 1-1-4m-3 20 4-1-1 4" stroke="var(--accent-strong)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
        </div>
    );
}
