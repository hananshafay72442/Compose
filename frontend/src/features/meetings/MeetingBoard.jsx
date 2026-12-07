import { memo, useRef, useState } from 'react';
import styles from './Meeting.module.css';

const colors = [
    ['Ink', '#293347'], ['Blue', '#3456dd'], ['Green', '#147c66'], ['Rose', '#b73453'], ['Amber', '#a86814'],
];

const Drawing = memo(function Drawing({ stroke }) {
    const { points, color } = stroke;
    if (points.length === 1) return <circle cx={points[0][0]} cy={points[0][1] * .6} r="3" fill={color} />;
    return <polyline points={points.map(([x, y]) => `${x},${y * .6}`).join(' ')}
        fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />;
});

export default function MeetingBoard({ strokes, send, ready }) {
    const [color, setColor] = useState(colors[0][1]);
    const [confirmClear, setConfirmClear] = useState(false);
    const [error, setError] = useState('');
    const drawing = useRef(null);
    const preview = useRef(null);

    function position(event, bounds) {
        const { left, top, width, height } = bounds;
        return [
            Math.round(Math.max(0, Math.min(1, (event.clientX - left) / width)) * 1000),
            Math.round(Math.max(0, Math.min(1, (event.clientY - top) / height)) * 1000),
        ];
    }

    function start(event) {
        if (!ready || drawing.current || event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        const bounds = event.currentTarget.getBoundingClientRect();
        drawing.current = { pointer: event.pointerId, color, bounds, points: [position(event, bounds)] };
        preview.current.setAttribute('stroke', color);
        preview.current.setAttribute('d', path(drawing.current.points));
    }

    function path(points) {
        const [x, y] = points[0];
        return `M${x} ${y * .6}h.1 ` + points.slice(1).map(([px, py]) => `L${px} ${py * .6}`).join(' ');
    }

    function move(event) {
        const current = drawing.current;
        if (!current || event.pointerId !== current.pointer) return;
        const point = position(event, current.bounds);
        const [x, y] = current.points.at(-1);
        if (Math.abs(point[0] - x) + Math.abs(point[1] - y) < 2) return;
        current.points.push(point);
        if (current.points.length >= 480) current.points = current.points.filter((_, index) => index % 2 === 0);
        preview.current.setAttribute('d', path(current.points));
    }

    function finish(event) {
        const current = drawing.current;
        if (!current || event.pointerId !== current.pointer) return;
        drawing.current = null;
        if (event.type !== 'pointerup') {
            preview.current.removeAttribute('d');
            return;
        }
        const stride = Math.ceil(current.points.length / 239);
        const points = current.points.filter((_, index) => index % stride === 0);
        if (points.at(-1) !== current.points.at(-1)) points.push(current.points.at(-1));
        setError('');
        send('stroke', { color: current.color, points })
            .catch(failure => setError(failure.message))
            .finally(() => { if (!drawing.current) preview.current?.removeAttribute('d'); });
    }

    async function clear() {
        setError('');
        try {
            await send('clear', {});
            setConfirmClear(false);
        } catch (failure) {
            setError(failure.message);
        }
    }

    return <div className={styles.drawingPanel}>
        <div className={styles.boardToolbar}>
            <span className={styles.boardLabel}>Clears when the meeting ends</span>
            <div className={styles.palette} role="group" aria-label="Pen color">
                {colors.map(([name, value]) => <button key={name} type="button" className={styles.swatch}
                    aria-label={name} aria-pressed={color === value} onClick={() => setColor(value)}>
                    <span style={{ backgroundColor: value }} />
                </button>)}
            </div>
            {confirmClear ? <div className={styles.clearConfirm}>
                <span>Clear for everyone?</span>
                <button type="button" onClick={clear} disabled={!ready}>Clear</button>
                <button type="button" onClick={() => setConfirmClear(false)}>Cancel</button>
            </div> : <button type="button" onClick={() => setConfirmClear(true)} disabled={!ready || !strokes.length}>Clear board</button>}
        </div>
        {error && <p className={styles.feedback} role="alert">{error}</p>}
        <svg viewBox="0 0 1000 600" className={styles.drawing} aria-label="Shared sketch canvas"
            onPointerDown={start} onPointerMove={move} onPointerUp={finish}
            onPointerCancel={finish} onLostPointerCapture={finish}>
            {strokes.map(stroke => <Drawing key={stroke.id} stroke={stroke} />)}
            <path ref={preview} fill="none" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
    </div>;
}
