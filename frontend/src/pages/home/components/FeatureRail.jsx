import { useEffect, useRef, useState } from 'react';
import { LandingIcon } from './LandingArt';
import FeaturePreview from './FeaturePreview';
import useFeaturePreviews from './useFeaturePreviews';
import styles from './FeatureRail.module.css';
import motionStyles from './FeatureCardMotion.module.css';

const features = [
    { type: 'room', title: 'Project rooms', text: 'Give every project its own space for teammates, announcements, and ongoing work.' },
    { type: 'chat', title: 'Group conversations', text: 'Keep topics in separate groups. Reply to a message, mention a teammate, or share a file.' },
    { type: 'board', title: 'Visual Board', text: 'Pin notes and resources to a shared board so your team can see how ideas fit together.' },
    { type: 'video', title: 'Video Workbench', text: 'Leave feedback at the exact moment it belongs, then revisit it with your team.' },
    { type: 'calendar', title: 'Events and deadlines', text: 'Plan meetings, track due dates, and get reminders for what’s coming up.' },
];

const clamp = (value, max) => Math.min(max, Math.max(0, value));
const pageOffset = ({ range, travel, start }) => clamp(window.scrollY - start, travel) / travel * range;

export default function FeatureRail() {
    const section = useRef(null);
    const scene = useRef(null);
    const viewport = useRef(null);
    const progress = useRef(null);
    const geometry = useRef({ range: 0, travel: 0, start: 0, step: 0 });
    const [edge, setEdge] = useState('start');
    const interaction = useFeaturePreviews(viewport);

    useEffect(() => {
        const container = section.current;
        const panel = scene.current;
        const rail = viewport.current;
        const bar = progress.current;
        const strip = rail.firstElementChild;
        const desktop = matchMedia('(min-width: 900px) and (hover: hover) and (pointer: fine)');
        const touch = matchMedia('(any-pointer: coarse)');
        const motion = matchMedia('(prefers-reduced-motion: reduce)');
        const media = [desktop, touch, motion];
        let frame = 0;
        let pinned = false;
        let lastLeft = -1;
        let lastEdge = 'start';

        function updateProgress() {
            const { range } = geometry.current;
            const left = clamp(rail.scrollLeft, range);
            const scale = range ? .12 + .88 * left / range : 1;
            bar.style.transform = `scaleX(${scale})`;
            const nextEdge = range < 2 ? 'both' : left < 2 ? 'start' : left >= range - 2 ? 'end' : 'middle';
            if (nextEdge !== lastEdge) {
                lastEdge = nextEdge;
                setEdge(nextEdge);
            }
        }

        function syncPage() {
            frame = 0;
            const left = Math.round(pageOffset(geometry.current));
            if (left === lastLeft) return;
            lastLeft = left;
            rail.scrollLeft = left;
        }

        function onPageScroll() {
            if (!frame && Math.round(pageOffset(geometry.current)) !== lastLeft) {
                frame = requestAnimationFrame(syncPage);
            }
        }

        function measure() {
            const range = Math.max(0, rail.scrollWidth - rail.clientWidth);
            const height = panel.offsetHeight;
            const top = Math.max(78, Math.round((window.innerHeight - height) / 2));
            const start = window.scrollY + container.getBoundingClientRect().top - top;
            const step = strip.children[1].offsetLeft - strip.firstElementChild.offsetLeft;
            const canPin = desktop.matches && !touch.matches && !motion.matches && range > 2
                && height + top + 18 < window.innerHeight;
            const travel = canPin ? Math.max(1, Math.round(range * .86)) : 0;

            geometry.current = { range, travel, start, step };
            if (pinned !== canPin) {
                pinned = canPin;
                container.dataset.pinned = String(pinned);
                if (pinned) window.addEventListener('scroll', onPageScroll, { passive: true });
                else window.removeEventListener('scroll', onPageScroll);
            }
            if (pinned) {
                container.style.setProperty('--rail-top', `${top}px`);
                container.style.setProperty('--rail-travel', `${travel + 72}px`);
                cancelAnimationFrame(frame);
                lastLeft = -1;
                syncPage();
            } else {
                cancelAnimationFrame(frame);
                frame = 0;
            }
            updateProgress();
        }

        const observer = new ResizeObserver(measure);
        observer.observe(panel);
        observer.observe(strip);
        observer.observe(container.parentElement);
        window.addEventListener('resize', measure);
        rail.addEventListener('scroll', updateProgress, { passive: true });
        media.forEach(query => query.addEventListener('change', measure));
        measure();

        return () => {
            observer.disconnect();
            window.removeEventListener('resize', measure);
            window.removeEventListener('scroll', onPageScroll);
            rail.removeEventListener('scroll', updateProgress);
            media.forEach(query => query.removeEventListener('change', measure));
            cancelAnimationFrame(frame);
        };
    }, []);

    function scrollRail(next, behavior) {
        const { range, travel, start } = geometry.current;
        const offset = clamp(next, range);
        if (travel) window.scrollTo({ top: start + offset / range * travel, behavior });
        else viewport.current.scrollTo({ left: offset, behavior });
    }

    function browse(direction) {
        const { range, step, travel } = geometry.current;
        const left = travel ? pageOffset(geometry.current) : viewport.current.scrollLeft;
        if (direction < 0 ? left < 2 : left >= range - 2) return;
        const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
        scrollRail(left + direction * step, behavior);
    }

    function handleRailKey(event) {
        if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
        event.preventDefault();
        browse(event.key === 'ArrowRight' ? 1 : -1);
    }

    function revealFocusedPreview(event) {
        if (!geometry.current.travel) return;
        const card = event.target.closest('[data-feature]');
        if (!card) return;
        const rail = viewport.current;
        const left = pageOffset(geometry.current);
        const offset = Math.max(card.offsetLeft + card.offsetWidth - rail.clientWidth, Math.min(left, card.offsetLeft));
        if (Math.abs(offset - left) > 1) scrollRail(offset, 'instant');
    }

    return (
        <section id="about" ref={section} className={styles.section} aria-labelledby="about-title">
            <div ref={scene} className={styles.scene}>
                <header className={styles.heading}>
                    <div>
                        <h2 id="about-title">A room for how you work.</h2>
                        <p>Start with a room and bring in the tools your team needs.</p>
                    </div>
                    <div className={styles.controls}>
                        <button type="button" aria-label="Scroll features left" aria-controls="landing-features" aria-disabled={edge === 'start' || edge === 'both'}
                            onClick={() => browse(-1)}><LandingIcon name="left" /></button>
                        <button type="button" aria-label="Scroll features right" aria-controls="landing-features" aria-disabled={edge === 'end' || edge === 'both'}
                            onClick={() => browse(1)}><LandingIcon name="right" /></button>
                    </div>
                </header>
                <div className={styles.frame} data-edge={edge}>
                    <div id="landing-features" ref={viewport} className={styles.viewport} role="region" aria-label="Compose features"
                        tabIndex={0} onKeyDown={handleRailKey} onFocus={revealFocusedPreview}>
                        <ul className={styles.rail}>
                            {features.map(({ type, title, text }) => (
                                <li key={type} className={styles.card} data-feature={type}
                                    onPointerEnter={event => {
                                        if (event.pointerType === 'mouse') interaction.current?.enter(event.currentTarget);
                                    }}
                                    onPointerLeave={event => {
                                        if (event.pointerType === 'mouse') interaction.current?.leave(event.currentTarget);
                                    }}>
                                    <FeaturePreview type={type} />
                                    <div className={styles.cardCopy}>
                                        <LandingIcon name={type} />
                                        <h3>{title}</h3>
                                        <p>{text}</p>
                                    </div>
                                    <span className={motionStyles.cover} aria-hidden="true">
                                        <i /><i /><i /><i data-cover-end />
                                    </span>
                                    <button className={styles.previewButton} type="button" aria-label={`Preview ${title}`} aria-pressed="false"
                                        onClick={event => interaction.current?.press(event.currentTarget.parentElement, event.detail === 0)}>
                                        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor"
                                            strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                            <path d="m10 8 6 4-6 4zM5 9a8 8 0 1 0 3-4M5 4v5h5" />
                                        </svg>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </div>
                </div>
                <div className={styles.progress} aria-hidden="true"><span ref={progress} /></div>
            </div>
        </section>
    );
}
