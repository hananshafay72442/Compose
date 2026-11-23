import { useEffect, useRef, useState } from 'react';
import LandingArt, { LandingIcon } from './LandingArt';
import styles from './FeatureRail.module.css';

const features = [
    { type: 'room', title: 'Project rooms', text: 'Give every project its own space for teammates, announcements, and ongoing work.' },
    { type: 'chat', title: 'Group conversations', text: 'Keep topics in separate groups. Reply to a message, mention a teammate, or share a file.' },
    { type: 'board', title: 'Visual Board', text: 'Pin notes and resources to a shared board so your team can see how ideas fit together.' },
    { type: 'video', title: 'Video Workbench', text: 'Leave feedback at the exact moment it belongs, then revisit it with your team.' },
    { type: 'calendar', title: 'Events and deadlines', text: 'Plan meetings, track due dates, and get reminders for what’s coming up.' },
];

const clamp = (value, max) => Math.min(max, Math.max(0, value));

export default function FeatureRail() {
    const section = useRef(null);
    const scene = useRef(null);
    const viewport = useRef(null);
    const geometry = useRef({ range: 0, travel: 0, top: 0 });
    const [edge, setEdge] = useState('start');

    useEffect(() => {
        const container = section.current;
        const panel = scene.current;
        const rail = viewport.current;
        const motion = matchMedia('(prefers-reduced-motion: reduce)');
        let frame = 0;

        function setProgress() {
            const { range } = geometry.current;
            const progress = range ? rail.scrollLeft / range : 0;
            panel.style.setProperty('--rail-progress', progress.toFixed(4));
            setEdge(rail.scrollLeft < 2 ? 'start' : rail.scrollLeft >= range - 2 ? 'end' : 'middle');
        }

        function onPageScroll() {
            if (frame || !geometry.current.travel) return;
            frame = requestAnimationFrame(() => {
                frame = 0;
                const { range, travel, top } = geometry.current;
                if (!travel) return;
                const distance = clamp(top - container.getBoundingClientRect().top, travel);
                rail.scrollLeft = distance / travel * range;
            });
        }

        function measure() {
            const range = Math.max(0, rail.scrollWidth - rail.clientWidth);
            const height = panel.offsetHeight;
            const top = Math.max(78, Math.round((innerHeight - height) / 2));
            const canPin = !motion.matches && range > 2 && height + top + 18 < innerHeight;
            const travel = canPin ? Math.round(range * .86) : 0;
            geometry.current = { range, travel, top };
            container.dataset.pinned = String(canPin);
            container.style.setProperty('--rail-top', `${top}px`);
            container.style.setProperty('--rail-travel', `${travel ? travel + 72 : 0}px`);
            if (canPin) onPageScroll();
            setProgress();
        }

        const observer = new ResizeObserver(measure);
        const cardVisibility = new IntersectionObserver(entries => {
            for (const entry of entries) entry.target.dataset.inView = String(entry.isIntersecting);
        }, { root: rail, threshold: .72 });
        for (const card of rail.firstElementChild.children) cardVisibility.observe(card);
        observer.observe(panel);
        observer.observe(rail.firstElementChild);
        window.addEventListener('resize', measure);
        window.addEventListener('scroll', onPageScroll, { passive: true });
        motion.addEventListener('change', measure);
        rail.addEventListener('scroll', setProgress, { passive: true });
        measure();

        return () => {
            observer.disconnect();
            cardVisibility.disconnect();
            window.removeEventListener('resize', measure);
            window.removeEventListener('scroll', onPageScroll);
            motion.removeEventListener('change', measure);
            rail.removeEventListener('scroll', setProgress);
            cancelAnimationFrame(frame);
        };
    }, []);

    function scrollRail(next, behavior = 'smooth') {
        const { range, travel, top } = geometry.current;
        const offset = clamp(next, range);
        if (travel) {
            const start = window.scrollY + section.current.getBoundingClientRect().top - top;
            window.scrollTo({ top: start + offset / range * travel, behavior });
        } else {
            viewport.current.scrollTo({ left: offset, behavior });
        }
    }

    function browse(direction) {
        const rail = viewport.current;
        const { range } = geometry.current;
        if (direction < 0 ? rail.scrollLeft < 2 : rail.scrollLeft >= range - 2) return;
        const step = rail.children[0].children[1].offsetLeft - rail.children[0].children[0].offsetLeft;
        const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
        scrollRail(rail.scrollLeft + direction * step, behavior);
    }

    function handleRailKey(event) {
        if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
        event.preventDefault();
        browse(event.key === 'ArrowRight' ? 1 : -1);
    }

    const swipe = useRef(null);

    function startSwipe(event) {
        if (event.pointerType !== 'touch' || !geometry.current.travel) return;
        swipe.current = { x: event.clientX, y: event.clientY, offset: viewport.current.scrollLeft };
    }

    function moveSwipe(event) {
        const start = swipe.current;
        if (!start) return;
        const dx = event.clientX - start.x;
        if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(event.clientY - start.y)) {
            scrollRail(start.offset - dx, 'instant');
        }
    }

    function endSwipe() {
        swipe.current = null;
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
                        <button type="button" aria-label="Scroll features left" aria-controls="landing-features" aria-disabled={edge === 'start'}
                            onClick={() => browse(-1)}><LandingIcon name="left" /></button>
                        <button type="button" aria-label="Scroll features right" aria-controls="landing-features" aria-disabled={edge === 'end'}
                            onClick={() => browse(1)}><LandingIcon name="right" /></button>
                    </div>
                </header>
                <div id="landing-features" ref={viewport} className={styles.viewport} role="region" aria-label="Compose features"
                    tabIndex={0} onKeyDown={handleRailKey} onPointerDown={startSwipe} onPointerMove={moveSwipe}
                    onPointerUp={endSwipe} onPointerCancel={endSwipe}>
                    <ul className={styles.rail}>
                        {features.map(({ type, title, text }) => (
                            <li key={type} className={styles.card} data-feature={type}>
                                <div className={styles.art} data-landing-art aria-hidden="true"><LandingArt type={type} /></div>
                                <div className={styles.cardCopy}>
                                    <LandingIcon name={type} />
                                    <h3>{title}</h3>
                                    <p>{text}</p>
                                </div>
                            </li>
                        ))}
                    </ul>
                </div>
                <div className={styles.progress} aria-hidden="true"><span /></div>
            </div>
        </section>
    );
}
