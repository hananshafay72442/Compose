import { useEffect, useRef, useState } from 'react';
import styles from './RoomWorkspace.module.css';

export default function SidebarResizeHandle({ side = 'groups' }) {
    const info = side === 'info';
    const storageKey = `compose.${info ? 'room-info' : 'groups-sidebar'}-width`;
    const minimum = info ? 300 : 240;
    const handle = useRef(null);
    const drag = useRef(null);
    const controls = useRef(null);
    const [width, setWidth] = useState(minimum);
    const [limit, setLimit] = useState(minimum);

    useEffect(() => {
        const element = handle.current;
        const panel = element.closest(info ? 'dialog' : 'aside');
        const shell = panel.parentElement;
        const property = info ? '--room-info-width' : '--groups-width';
        function maximum() {
            const other = shell.querySelector(info ? ':scope > aside' : '#room-info-panel[open]');
            const otherWidth = other && getComputedStyle(other).visibility !== 'hidden' ? other.getBoundingClientRect().width : 0;
            const fraction = !info && shell.dataset.infoOpen === 'true' ? .35 : .45;
            return Math.max(minimum, Math.floor(Math.min(info ? 560 : 520, shell.clientWidth * fraction, shell.clientWidth - otherWidth - 360)));
        }
        function defaultWidth() { return info ? Math.max(320, Math.min(400, shell.clientWidth * .28)) : Math.max(248, Math.min(320, innerWidth * .24)); }
        function measure() {
            if (innerWidth <= 800 || !panel.getClientRects().length) return;
            setWidth(Math.round(panel.getBoundingClientRect().width));
            setLimit(maximum());
        }
        function apply(value, save = false) {
            const next = Math.round(Math.max(minimum, Math.min(maximum(), value)));
            shell.style.setProperty(property, `${next}px`);
            setWidth(next); setLimit(maximum());
            if (save) { try { localStorage.setItem(storageKey, String(next)); } catch { /* Optional preference. */ } }
        }
        function resize() {
            if (innerWidth <= 800) return;
            let preferred; try { preferred = Number(localStorage.getItem(storageKey)); } catch { /* Optional preference. */ }
            apply(Number.isFinite(preferred) && preferred >= minimum ? preferred : defaultWidth());
        }
        const controller = { apply, maximum, defaultWidth, shell, readWidth: () => Number.parseFloat(shell.style.getPropertyValue(property)) || panel.getBoundingClientRect().width };
        controls.current = controller;
        resize();
        const observer = new ResizeObserver(measure);
        observer.observe(panel); observer.observe(shell);
        window.addEventListener('resize', resize);
        return () => {
            observer.disconnect(); window.removeEventListener('resize', resize);
            if (drag.current) shell.removeAttribute('data-sidebar-resizing');
            drag.current = null; controls.current = null;
        };
    }, [info, minimum, storageKey]);

    function finish(event) {
        if (!drag.current) return;
        drag.current = null;
        const controller = controls.current;
        controller?.shell.removeAttribute('data-sidebar-resizing');
        if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
        controller?.apply(controller.readWidth(), true);
    }
    return <div ref={handle} className={styles.sidebarResize} data-side={side} role="separator" tabIndex={0}
        aria-label={info ? 'Resize room info panel' : 'Resize conversations sidebar'} aria-orientation="vertical"
        aria-controls={info ? 'room-info-panel' : 'room-sidebar'} aria-valuemin={minimum} aria-valuemax={limit} aria-valuenow={width}
        title="Drag to resize · Arrow keys to adjust · Double-click to reset"
        onPointerDown={event => {
            if (event.button !== 0) return;
            event.preventDefault(); event.currentTarget.focus(); event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = { x: event.clientX, width };
            controls.current?.shell.setAttribute('data-sidebar-resizing', 'true');
        }} onPointerMove={event => {
            if (drag.current) controls.current?.apply(drag.current.width + (event.clientX - drag.current.x) * (info ? -1 : 1));
        }} onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}
        onDoubleClick={() => {
            const controller = controls.current;
            try { localStorage.removeItem(storageKey); } catch { /* Optional preference. */ }
            controller?.apply(controller.defaultWidth());
        }} onKeyDown={event => {
            const controller = controls.current;
            const next = event.key === 'ArrowLeft' ? width + (info ? 10 : -10)
                : event.key === 'ArrowRight' ? width + (info ? -10 : 10)
                : event.key === 'Home' ? minimum : event.key === 'End' ? controller?.maximum() : null;
            if (next != null) { event.preventDefault(); controller?.apply(next, true); }
        }} />;
}
