import { useEffect, useRef } from 'react';

const clamp = value => Math.max(0, Math.min(1, value));
const sampleCount = 384;

function pointAt(points, cursor) {
    const from = Math.min(sampleCount - 1, Math.floor(cursor));
    const a = points[from];
    const b = points[from + 1];
    const fraction = cursor - from;
    return { x: a.x + (b.x - a.x) * fraction, y: a.y + (b.y - a.y) * fraction };
}

export default function useWorkTrail() {
    const ref = useRef(null);
    useEffect(() => {
        const element = ref.current;
        const pen = element.querySelector('[data-trail-tip]');
        const stops = [...element.querySelectorAll('[data-trail-stop]')];
        const paths = [...element.querySelectorAll('[data-trail-path]')];
        const samples = new Map();
        const motion = window.matchMedia('(prefers-reduced-motion: reduce)');

        let nearby = !('IntersectionObserver' in window);
        let running = false;
        let frame = 0;
        let lastTime = 0;
        let progress = null;
        let goal = 0;
        let needsScroll = true;
        let needsLayout = true;
        let geometry;

        function measure(box) {
            const path = paths.find(line => line.ownerSVGElement.clientWidth > 0);
            if (!path || !box.height) return null;
            const { width, height } = path.ownerSVGElement.viewBox.baseVal;
            if (!samples.has(path)) {
                const total = path.getTotalLength();
                samples.set(path, Array.from({ length: sampleCount + 1 }, (_, index) =>
                    path.getPointAtLength(total * index / sampleCount)));
            }
            // Keep the SVG samples through resizes and scale them to the current viewport.
            const points = samples.get(path).map(point => ({
                x: point.x * box.width / width, y: point.y * box.height / height,
            }));
            const crossings = stops.map(stop => {
                const marker = stop.querySelector('[data-trail-stamp]').getBoundingClientRect();
                const x = marker.left - box.left + marker.width / 2;
                const y = marker.top - box.top + marker.height / 2;
                let bestIndex = 0;
                let minimum = Infinity;
                points.forEach((point, index) => {
                    const distance = (point.x - x) ** 2 + (point.y - y) ** 2;
                    if (distance < minimum) {
                        minimum = distance;
                        bestIndex = index;
                    }
                });
                return bestIndex / sampleCount;
            });
            return { points, crossings };
        }

        function paint() {
            const cursor = progress * sampleCount;
            const { points, crossings } = geometry;
            const { x, y } = pointAt(points, cursor);
            // Interpolate the tangent as well as the position for smooth turns at low speeds.
            const before = pointAt(points, Math.max(0, cursor - 2));
            const after = pointAt(points, Math.min(sampleCount, cursor + 2));
            const angle = Math.atan2(after.y - before.y, after.x - before.x);

            if (!element.dataset.trailPlaying) element.dataset.trailPlaying = 'true';
            element.style.setProperty('--remaining', (1 - progress).toFixed(5));
            pen.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) rotate(${angle.toFixed(4)}rad)`;
            pen.style.opacity = String(clamp(progress * 65));
            stops.forEach((stop, index) => {
                const reached = stop.dataset.arrived === 'true';
                if (!reached && progress >= crossings[index]) stop.dataset.arrived = 'true';
                else if (reached && progress < crossings[index] - .012) delete stop.dataset.arrived;
            });
        }

        function draw(time) {
            frame = 0;
            if (needsScroll || needsLayout) {
                const box = element.getBoundingClientRect();
                if (needsLayout) geometry = measure(box);
                const distance = window.innerHeight * .68 - box.top;
                const startDelay = Math.min(48, box.height * .1);
                goal = box.height ? clamp((distance - startDelay) / (box.height - startDelay)) : 0;
                needsScroll = false;
                needsLayout = false;
            }
            if (!geometry) return;

            const elapsed = lastTime ? Math.min(48, time - lastTime) : 16;
            progress = progress === null ? goal : progress + (goal - progress) * (1 - Math.exp(-elapsed / 72));
            if (Math.abs(goal - progress) < .0005) progress = goal;
            paint();
            if (progress !== goal) {
                lastTime = time;
                frame = requestAnimationFrame(draw);
            } else lastTime = 0;
        }

        function schedule() {
            if (running && !frame) frame = requestAnimationFrame(draw);
        }

        function onScroll() {
            needsScroll = true;
            schedule();
        }

        function onLayout() {
            needsLayout = true;
            schedule();
        }

        function stop() {
            running = false;
            window.removeEventListener('scroll', onScroll);
            window.removeEventListener('resize', onLayout);
            cancelAnimationFrame(frame);
            frame = 0;
            lastTime = 0;
            progress = null;
        }

        function update() {
            if (!nearby || motion.matches) {
                stop();
                return;
            }
            if (running) return;
            running = true;
            window.addEventListener('scroll', onScroll, { passive: true });
            window.addEventListener('resize', onLayout);
            onLayout();
        }

        const visibility = 'IntersectionObserver' in window ? new IntersectionObserver(([entry]) => {
            nearby = entry.isIntersecting;
            update();
        }, { rootMargin: '120px 0px' }) : null;
        visibility?.observe(element);
        const resize = 'ResizeObserver' in window ? new ResizeObserver(onLayout) : null;
        resize?.observe(element);
        motion.addEventListener('change', update);
        update();

        return () => {
            visibility?.disconnect();
            resize?.disconnect();
            motion.removeEventListener('change', update);
            stop();
        };
    }, []);
    return ref;
}
