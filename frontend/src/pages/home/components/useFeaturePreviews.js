import { useEffect, useRef } from 'react';

export default function useFeaturePreviews(viewport) {
    const replay = useRef(null);

    useEffect(() => {
        const rail = viewport.current;
        const motion = matchMedia('(prefers-reduced-motion: reduce)');
        const previews = [...rail.querySelectorAll('[data-preview]')];
        const visible = new Set();
        const played = new WeakSet();
        let active = null;
        let timer = 0;
        let restart = 0;

        function stop() {
            cancelAnimationFrame(restart);
            active?.removeAttribute('data-playing');
            active = null;
        }

        function play(preview) {
            clearTimeout(timer);
            const wasPlaying = active === preview;
            stop();
            active = preview;
            if (wasPlaying) {
                // Give the browser a frame to remove the previous CSS timeline before replaying it.
                restart = requestAnimationFrame(() => {
                    restart = requestAnimationFrame(() => { preview.dataset.playing = ''; });
                });
            } else {
                preview.dataset.playing = '';
            }
        }

        function schedule() {
            clearTimeout(timer);
            if (active || motion.matches || document.hidden) return;
            const next = previews.find(preview => visible.has(preview) && !played.has(preview));
            if (next) timer = setTimeout(() => play(next), 150);
        }

        function finish(event) {
            if (!event.target.hasAttribute('data-preview-end') || !active?.contains(event.target)) return;
            played.add(active);
            stop();
            schedule();
        }

        function reset() {
            if (document.hidden || motion.matches) stop();
            schedule();
        }

        const observer = new IntersectionObserver(entries => {
            for (const { target, intersectionRatio } of entries) {
                if (intersectionRatio >= .65) visible.add(target);
                else visible.delete(target);
            }
            if (active && !visible.has(active)) stop();
            schedule();
        }, { threshold: .65 });
        previews.forEach(preview => observer.observe(preview));

        replay.current = preview => {
            if (!motion.matches && !document.hidden && visible.has(preview)) play(preview);
        };
        rail.addEventListener('animationend', finish);
        rail.addEventListener('scroll', schedule, { passive: true });
        document.addEventListener('visibilitychange', reset);
        motion.addEventListener('change', reset);
        return () => {
            observer.disconnect();
            clearTimeout(timer);
            stop();
            replay.current = null;
            rail.removeEventListener('animationend', finish);
            rail.removeEventListener('scroll', schedule);
            document.removeEventListener('visibilitychange', reset);
            motion.removeEventListener('change', reset);
        };
    }, [viewport]);

    return replay;
}
