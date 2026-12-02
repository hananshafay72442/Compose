import { useEffect, useRef } from 'react';
import RoomBuilders from './RoomBuilders';
import styles from './Hero.module.css';

const tools = [
    { key: 'video', title: 'Animate video timeline' },
    { key: 'board', title: 'Animate board checkmark' },
    { key: 'discussion', title: 'Animate conversation' },
];

export default function HeroVisual() {
    const visual = useRef(null);
    const play = useRef(() => {});

    useEffect(() => {
        const element = visual.current;
        const hero = element.closest('section');
        const reduced = matchMedia('(prefers-reduced-motion: reduce)');
        const mouse = matchMedia('(hover: hover) and (pointer: fine)');
        const animations = new Set();
        let visible = false;
        let timer;
        let frame = 0;
        let index = 0;

        const allowed = () => visible && !document.hidden && !reduced.matches;
        function animate(node, frames, options) {
            const animation = node.animate(frames, { duration: 650, easing: 'ease-in-out', ...options });
            animations.add(animation);
            animation.finished.catch(() => {}).finally(() => animations.delete(animation));
        }
        function schedule(delay = 4500) {
            clearTimeout(timer);
            if (allowed()) timer = setTimeout(() => {
                run(tools[index].key);
                index = (index + 1) % tools.length;
                schedule();
            }, delay);
        }
        function run(tool) {
            if (!allowed()) return;
            for (const animation of animations) animation.cancel();
            animations.clear();
            if (tool === 'board') {
                animate(element.querySelector('.' + styles.check), [
                    { strokeDasharray: '1', strokeDashoffset: '1' },
                    { strokeDasharray: '1', strokeDashoffset: '0' },
                ], { duration: 650 });
            } else if (tool === 'video') {
                animate(element.querySelector('.' + styles.playhead), [
                    { transform: 'translateX(0)' }, { transform: 'translateX(33px)', offset: .75 },
                    { transform: 'translateX(0)' },
                ], { duration: 1200 });
            } else {
                element.querySelectorAll('.' + styles.dots + ' circle').forEach((dot, i) => {
                    animate(dot, [{ transform: 'translateY(0)' }, { transform: 'translateY(-6px)' },
                        { transform: 'translateY(0)' }], { delay: i * 110 });
                });
            }
        }
        play.current = tool => { run(tool); schedule(5000); };
        function resetPointer() {
            cancelAnimationFrame(frame);
            frame = 0;
            element.style.removeProperty('transform');
        }
        function update() {
            element.dataset.motion = allowed() ? 'running' : 'paused';
            if (!allowed()) {
                clearTimeout(timer);
                for (const animation of animations) animation.cancel();
                animations.clear();
                resetPointer();
            } else schedule(1800);
        }
        function move(event) {
            if (!allowed() || !mouse.matches || event.pointerType !== 'mouse') return;
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => {
                frame = 0;
                const bounds = hero.getBoundingClientRect();
                const x = Math.max(-1, Math.min(1, (event.clientX - bounds.left) / bounds.width * 2 - 1));
                const y = Math.max(-1, Math.min(1, (event.clientY - bounds.top) / bounds.height * 2 - 1));
                element.style.transform = `perspective(1000px) translate3d(${x * 6}px, ${y * 4}px, 0) rotateX(${-y * 1.5}deg) rotateY(${x * 2}deg) rotateZ(${x * .65}deg)`;
            });
        }
        const observer = new IntersectionObserver(([entry]) => {
            visible = entry.isIntersecting;
            update();
        }, { threshold: .08 });
        observer.observe(element);
        document.addEventListener('visibilitychange', update);
        reduced.addEventListener('change', update);
        mouse.addEventListener('change', resetPointer);
        hero.addEventListener('pointermove', move, { passive: true });
        hero.addEventListener('pointerleave', resetPointer);
        hero.addEventListener('pointercancel', resetPointer);
        return () => {
            observer.disconnect();
            clearTimeout(timer);
            resetPointer();
            animations.forEach(animation => animation.cancel());
            play.current = () => {};
            document.removeEventListener('visibilitychange', update);
            reduced.removeEventListener('change', update);
            mouse.removeEventListener('change', resetPointer);
            hero.removeEventListener('pointermove', move);
            hero.removeEventListener('pointerleave', resetPointer);
            hero.removeEventListener('pointercancel', resetPointer);
        };
    }, []);

    return (
        <div className={styles.visual} ref={visual} data-motion="paused"
            role="group" aria-label="Explore the illustrated workspace">
            <div className={styles.blob} aria-hidden="true" />
            <RoomBuilders />
            {tools.map(({ key, title }) => (
                <button key={key} type="button" className={styles.spot} data-tool={key}
                    aria-label={title} onClick={() => play.current(key)}>
                    <span aria-hidden="true">+</span>
                </button>
            ))}
        </div>
    );
}
