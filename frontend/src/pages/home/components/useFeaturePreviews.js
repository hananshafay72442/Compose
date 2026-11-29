import { useEffect, useRef } from 'react';

export default function useFeaturePreviews(viewport) {
    const interaction = useRef(null);

    useEffect(() => {
        const rail = viewport.current;
        const motion = matchMedia('(prefers-reduced-motion: reduce)');
        const cards = [...rail.querySelectorAll('[data-feature]')];
        const visibility = new Map();
        const played = new WeakSet();
        let active = null;
        let hovered = null;
        let source = null;
        let playing = false;
        let timer = 0;
        let restart = 0;

        function canAnimate() {
            return !motion.matches && !document.hidden;
        }

        function isVisible(card) {
            return visibility.get(card) >= .6;
        }

        function stopAnimation(card) {
            cancelAnimationFrame(restart);
            playing = false;
            card.removeAttribute('data-card-motion');
            card.querySelector('[data-preview]').removeAttribute('data-playing');
        }

        function close() {
            if (!active) return;
            stopAnimation(active);
            active.removeAttribute('data-feature-active');
            active.querySelector('button').setAttribute('aria-pressed', 'false');
            active = null;
            source = null;
        }

        function reveal(card, trigger) {
            clearTimeout(timer);
            const replay = card === active;
            if (replay) stopAnimation(card);
            else {
                close();
                active = card;
                card.dataset.featureActive = '';
                card.querySelector('button').setAttribute('aria-pressed', 'true');
            }
            source = trigger;
            playing = true;

            function play() {
                card.dataset.cardMotion = '';
                card.querySelector('[data-preview]').dataset.playing = '';
            }

            if (replay) {
                // Let the previous CSS timelines clear before starting a replay.
                restart = requestAnimationFrame(() => { restart = requestAnimationFrame(play); });
            } else {
                play();
            }
        }

        function schedule() {
            clearTimeout(timer);
            if (!canAnimate() || playing || isVisible(hovered) || source === 'press') return;
            const next = cards.find(card => isVisible(card) && !played.has(card));
            if (next) timer = setTimeout(() => reveal(next, 'auto'), 170);
        }

        const observer = new IntersectionObserver(entries => {
            for (const { target, intersectionRatio } of entries) {
                visibility.set(target, intersectionRatio);
                if (target === active && intersectionRatio < .18) close();
            }
            schedule();
        }, { threshold: [.18, .6] });
        cards.forEach(card => observer.observe(card));

        function finish(event) {
            if (!active?.contains(event.target)) return;
            if (event.target.hasAttribute('data-preview-end')) {
                active.querySelector('[data-preview]').removeAttribute('data-playing');
                playing = false;
                played.add(active);
                schedule();
            }
            if (event.target.hasAttribute('data-cover-end')) active.removeAttribute('data-card-motion');
        }

        function reset() {
            hovered = null;
            close();
            schedule();
        }

        interaction.current = {
            enter(card) {
                hovered = card;
                if (canAnimate() && isVisible(card)) {
                    if (card === active && playing) {
                        clearTimeout(timer);
                        source = 'hover';
                    } else {
                        reveal(card, 'hover');
                    }
                }
            },
            leave(card) {
                if (hovered === card) hovered = null;
                if (card === active && source === 'hover') close();
                schedule();
            },
            press(card, keyboard) {
                if (!canAnimate()) return;
                const fromHover = !keyboard && hovered === card;
                if (card === active && source === 'press' && !fromHover) {
                    close();
                    schedule();
                } else {
                    reveal(card, fromHover ? 'hover' : 'press');
                }
            },
        };

        rail.addEventListener('animationend', finish);
        rail.addEventListener('scroll', schedule, { passive: true });
        document.addEventListener('visibilitychange', reset);
        motion.addEventListener('change', reset);
        return () => {
            observer.disconnect();
            clearTimeout(timer);
            close();
            interaction.current = null;
            rail.removeEventListener('animationend', finish);
            rail.removeEventListener('scroll', schedule);
            document.removeEventListener('visibilitychange', reset);
            motion.removeEventListener('change', reset);
        };
    }, [viewport]);

    return interaction;
}
