import { useEffect, useRef, useState } from 'react';
import styles from './RoomWorkspace.module.css';

const storageKey = 'compose.groups-sidebar-width';
export default function SidebarResizeHandle() {
    const handle = useRef(null);
    const drag = useRef(null);
    const [width, setWidth] = useState(() => {
        let saved; try { saved = Number(localStorage.getItem(storageKey)); } catch { /* Optional preference. */ }
        return Math.round(Math.max(240, Math.min(520, innerWidth * .45, Number.isFinite(saved) && saved >= 240 ? saved : Math.max(248, Math.min(320, innerWidth * .24)))));
    });
    const [limit, setLimit] = useState(Math.max(240, Math.min(520, innerWidth * .45)));
    function shell() { return handle.current?.closest('aside')?.parentElement; }
    function maximum() { return Math.max(240, Math.min(520, (shell()?.clientWidth || innerWidth) - 360, innerWidth * .45)); }
    function apply(value, save = false) {
        const next = Math.round(Math.max(240, Math.min(maximum(), value)));
        shell()?.style.setProperty('--groups-width', `${next}px`); setWidth(next);
        if (save) { try { localStorage.setItem(storageKey, String(next)); } catch { /* Storage can be unavailable. */ } }
    }
    useEffect(() => {
        shell()?.style.setProperty('--groups-width', `${width}px`);
        const resize = () => {
            if (innerWidth <= 800) return;
            let preferred; try { preferred = Number(localStorage.getItem(storageKey)); } catch { /* Optional preference. */ }
            setLimit(maximum());
            apply(preferred >= 240 ? preferred : Number.parseFloat(shell()?.style.getPropertyValue('--groups-width')) || width);
        };
        window.addEventListener('resize', resize);
        return () => window.removeEventListener('resize', resize);
        // This handle owns the width of its surrounding room shell.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    function finish(event) {
        if (!drag.current) return;
        drag.current = null; shell()?.removeAttribute('data-sidebar-resizing');
        if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
        apply(Number.parseFloat(shell()?.style.getPropertyValue('--groups-width')) || width, true);
    }
    return <div ref={handle} className={styles.sidebarResize} role="separator" tabIndex={0}
        aria-label="Resize conversations sidebar" aria-orientation="vertical" aria-controls="room-sidebar"
        aria-valuemin={240} aria-valuemax={Math.round(limit)} aria-valuenow={width}
        title="Drag to resize · Arrow keys to adjust · Double-click to reset"
        onPointerDown={event => {
            if (event.button !== 0) return;
            event.preventDefault(); event.currentTarget.focus(); event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = { x: event.clientX, width }; shell()?.setAttribute('data-sidebar-resizing', 'true');
        }} onPointerMove={event => { if (drag.current) apply(drag.current.width + event.clientX - drag.current.x); }}
        onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}
        onDoubleClick={() => { try { localStorage.removeItem(storageKey); } catch { /* Optional preference. */ } apply(Math.max(248, Math.min(320, innerWidth * .24))); }}
        onKeyDown={event => {
            const next = event.key === 'ArrowLeft' ? width - 10 : event.key === 'ArrowRight' ? width + 10 : event.key === 'Home' ? 240 : event.key === 'End' ? maximum() : null;
            if (next !== null) { event.preventDefault(); apply(next, true); }
        }} />;
}
