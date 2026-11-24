import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import styles from './VisualBoard.module.css';

const brushLayers = [
    [1, 0.06],
    [0.92, 0.09],
    [0.83, 0.16],
    [0.72, 0.24],
    [0.60, 0.38],
];
const strokeLimit = 64;
const segmentLimit = 1500;

function paintFelt(canvas, strokes, view) {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const density = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(8_000_000 / (width * height)));
    const pixelWidth = Math.round(width * density);
    const pixelHeight = Math.round(height * density);
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;

    const context = canvas.getContext('2d');
    if (!context) return;
    context.resetTransform();
    context.clearRect(0, 0, pixelWidth, pixelHeight);
    context.setTransform(density * view.zoom, 0, 0, density * view.zoom, density * view.x, density * view.y);
    context.strokeStyle = '#06150e';
    context.lineCap = 'round';
    context.lineJoin = 'round';

    for (const stroke of strokes) {
        const radius = stroke.width / 2;
        if ((stroke.right + radius) * view.zoom + view.x < 0
            || (stroke.left - radius) * view.zoom + view.x > width
            || (stroke.bottom + radius) * view.zoom + view.y < 0
            || (stroke.top - radius) * view.zoom + view.y > height) continue;
        // Broad translucent edges taper into the darker flattened fibers.
        for (const [fraction, opacity] of brushLayers) {
            context.lineWidth = stroke.width * fraction;
            context.globalAlpha = opacity;
            context.stroke(stroke.path);
        }
    }
}

function startStroke(point, zoom) {
    const path = new Path2D();
    path.moveTo(point.x, point.y);
    return {
        path, width: 76 / zoom, segments: 0,
        left: point.x, right: point.x, top: point.y, bottom: point.y,
    };
}

function boardPoint(event, surface, view) {
    const bounds = surface.getBoundingClientRect();
    const x = Math.max(0, Math.min(surface.clientWidth, event.clientX - bounds.left));
    const y = Math.max(0, Math.min(surface.clientHeight, event.clientY - bounds.top));
    return { x: (x - view.x) / view.zoom, y: (y - view.y) / view.zoom };
}

export default function FeltSurface({ view }) {
    const canvas = useRef(null);
    const strokes = useRef([]);
    const gesture = useRef(null);
    const frame = useRef(null);
    const currentView = useRef(view);
    const [brushing, setBrushing] = useState(false);

    useLayoutEffect(() => {
        currentView.current = view;
        if (strokes.current.length) paintFelt(canvas.current, strokes.current, view);
    }, [view]);

    useEffect(() => {
        const layer = canvas.current;
        const resize = new ResizeObserver(() => {
            if (strokes.current.length) paintFelt(layer, strokes.current, currentView.current);
        });
        resize.observe(layer);
        return () => {
            resize.disconnect();
            if (frame.current !== null) cancelAnimationFrame(frame.current);
        };
    }, []);

    function endBrush(event) {
        if (gesture.current?.id !== event.pointerId) return;
        gesture.current = null;
        setBrushing(false);
    }

    function brush(event) {
        const active = gesture.current;
        if (active?.id !== event.pointerId) return;
        if (!(event.buttons & 2)) {
            endBrush(event);
            return;
        }
        const point = boardPoint(event, event.currentTarget, view);
        if (Math.hypot(point.x - active.last.x, point.y - active.last.y) * view.zoom < 2) return;
        if (!active.stroke || active.stroke.segments >= segmentLimit) {
            active.stroke = startStroke(active.last, view.zoom);
            strokes.current.push(active.stroke);
            if (strokes.current.length > strokeLimit) strokes.current.shift();
        }
        const stroke = active.stroke;
        stroke.path.lineTo(point.x, point.y);
        stroke.segments += 1;
        stroke.left = Math.min(stroke.left, point.x);
        stroke.right = Math.max(stroke.right, point.x);
        stroke.top = Math.min(stroke.top, point.y);
        stroke.bottom = Math.max(stroke.bottom, point.y);
        active.last = point;
        if (frame.current !== null) return;
        frame.current = requestAnimationFrame(() => {
            frame.current = null;
            paintFelt(canvas.current, strokes.current, currentView.current);
        });
    }

    return <div className={styles.panSurface} data-pan-surface data-brushing={brushing || undefined} aria-hidden="true"
        onContextMenu={event => event.preventDefault()}
        onPointerDown={event => {
            if (event.button !== 2 || event.isPrimary === false || gesture.current) return;
            event.preventDefault();
            event.currentTarget.setPointerCapture(event.pointerId);
            gesture.current = { id: event.pointerId, last: boardPoint(event, event.currentTarget, view), stroke: null };
            setBrushing(true);
        }}
        onPointerMove={brush} onPointerUp={endBrush}
        onPointerCancel={endBrush} onLostPointerCapture={endBrush}>
        <canvas ref={canvas} className={styles.feltBrush} data-felt-brush />
    </div>;
}
