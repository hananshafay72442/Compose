// Use the viewer's own scale so selection, search highlights and the canvas stay aligned.
export function attachPdfZoom(viewer, container, signal, onZoom) {
    let width = container.clientWidth;
    let base = viewer.currentScale;
    // PDF.js rounds absolute scales to hundredths. Keep the requested ratio separately
    // so repeated zoom steps and rotations don't accumulate rounding errors.
    let ratio = 1;
    let gesture, pending, frame;

    function zoom(target, origin, pan) {
        ratio = Math.min(5, Math.max(.5, target));
        const scale = base * ratio;
        // PDF.js stretches the current canvas immediately and redraws once input settles.
        viewer.updateScale({
            scaleFactor: scale / viewer.currentScale,
            origin: origin || [container.clientWidth / 2, container.clientHeight / 2],
            pan, drawingDelay: 140,
        });
        onZoom(Math.round(ratio * 100));
    }

    function reset() {
        viewer.currentScaleValue = 'page-width';
        base = viewer.currentScale;
        container.scrollLeft = 0;
        ratio = 1;
        onZoom(100);
    }

    const resize = new ResizeObserver(() => {
        // Keyboard and address-bar changes should never reset the user's zoom.
        if (!container.clientWidth || width === container.clientWidth) return;
        base *= container.clientWidth / width;
        width = container.clientWidth;
        if (Math.abs(ratio - 1) < .015) reset();
        else zoom(ratio);
    });
    resize.observe(container);

    function local(x, y) {
        const rect = container.getBoundingClientRect();
        return [x - rect.left + container.offsetLeft, y - rect.top + container.offsetTop];
    }

    function fingers([a, b]) {
        return {
            center: local((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2),
            distance: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)),
        };
    }

    function draw() {
        frame = null;
        if (!pending) return;
        const { center, distance } = pending;
        const pan = center.map((v, i) => v - gesture.center[i]);
        zoom(gesture.ratio * distance / gesture.distance, gesture.center, pan);
        gesture.center = center;
        pending = null;
    }

    const active = { signal, passive: false };
    container.addEventListener('touchstart', event => {
        if (event.touches.length !== 2) return;
        event.preventDefault();
        gesture = { ...fingers(event.touches), ratio };
    }, active);
    container.addEventListener('touchmove', event => {
        if (!gesture || event.touches.length !== 2) return;
        event.preventDefault();
        pending = fingers(event.touches);
        frame ??= requestAnimationFrame(draw);
    }, active);
    function end() {
        cancelAnimationFrame(frame);
        draw();
        gesture = null;
    }
    container.addEventListener('touchend', end, { signal });
    container.addEventListener('touchcancel', end, { signal });
    container.addEventListener('dblclick', event => {
        event.preventDefault();
        if (ratio > 1.1) reset();
        else zoom(2, local(event.clientX, event.clientY));
    }, { signal });
    container.addEventListener('wheel', event => {
        if (!event.ctrlKey && !event.metaKey) return;
        event.preventDefault();
        zoom(ratio * Math.exp(-event.deltaY / 250), local(event.clientX, event.clientY));
    }, active);
    signal.addEventListener('abort', () => {
        cancelAnimationFrame(frame);
        resize.disconnect();
    }, { once: true });
    return { reset, step: factor => zoom(ratio * factor) };
}
