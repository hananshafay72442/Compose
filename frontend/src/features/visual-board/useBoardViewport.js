import { useCallback, useEffect, useRef, useState } from 'react';
import { cardWidth } from './boardLayout';

const initialView = { x: 0, y: 0, zoom: 1 };
const minZoom = 0.000001;
const maxZoom = 2.5;

function scaleView(current, zoom, x, y) {
    const scale = zoom / current.zoom;
    return { x: x - (x - current.x) * scale, y: y - (y - current.y) * scale, zoom };
}

function viewArea(element) {
    const { clientWidth, clientHeight } = element;
    const topOverlay = element.parentElement.querySelector('[data-board-overlay="top"]');
    const bottomOverlay = element.parentElement.querySelector('[data-board-overlay="bottom"]');
    const margin = Math.min(24, clientWidth / 6);
    const top = Math.min(topOverlay ? topOverlay.offsetTop + topOverlay.offsetHeight + 12 : 24, clientHeight / 3);
    const bottom = Math.max(bottomOverlay ? bottomOverlay.offsetTop - 12 : clientHeight - 24, clientHeight * 2 / 3);
    return { left: margin, top, width: clientWidth - 2 * margin, height: bottom - top };
}

export default function useBoardViewport(viewport) {
    const [view, setView] = useState(initialView);
    const [panning, setPanning] = useState(false);
    const pan = useRef(null);

    const zoomAt = useCallback((factor, x, y) => {
        setView(current => scaleView(current, Math.max(minZoom, Math.min(maxZoom, current.zoom * factor)), x, y));
    }, []);

    function zoomBy(factor) {
        const area = viewArea(viewport.current);
        zoomAt(factor, area.left + area.width / 2, area.top + area.height / 2);
    }

    const fitAll = useCallback(element => {
        if (!element) return;
        const pins = [...element.querySelectorAll('[data-pin-id]')];
        if (!pins.length) {
            setView(initialView);
            return;
        }
        const showLabels = element.closest('[data-appearance="whiteboard"]');
        const items = showLabels ? [...pins, ...element.querySelectorAll('[data-board-fit-label]')] : pins;
        const left = Math.min(...items.map(item => item.offsetLeft));
        const top = Math.min(...items.map(item => item.offsetTop));
        const right = Math.max(...items.map(item => item.offsetLeft + item.offsetWidth));
        const bottom = Math.max(...items.map(item => item.offsetTop + item.offsetHeight));
        const width = right - left || cardWidth;
        const height = bottom - top || 156;
        const area = viewArea(element);
        const zoom = Math.min(1, Math.max(1, area.width) / width, Math.max(1, area.height) / height);
        setView({
            x: area.left + (area.width - width * zoom) / 2 - left * zoom,
            y: area.top + (area.height - height * zoom) / 2 - top * zoom,
            zoom,
        });
    }, []);

    function showPosition({ x, y }) {
        const element = viewport.current;
        if (!element) return;
        const area = viewArea(element);
        setView(current => ({
            ...current,
            x: area.left + area.width / 2 - (x + cardWidth / 2) * current.zoom,
            y: area.top + Math.max(0, area.height / 2 - 80 * current.zoom) - y * current.zoom,
        }));
    }

    useEffect(() => {
        const element = viewport.current;
        function wheel(event) {
            if (event.ctrlKey || event.metaKey) {
                event.preventDefault();
                const bounds = element.getBoundingClientRect();
                zoomAt(Math.exp(-event.deltaY * 0.008), event.clientX - bounds.left, event.clientY - bounds.top);
                return;
            }
            const scrollArea = event.target.closest('[data-board-scroll]');
            if (scrollArea && scrollArea.scrollHeight > scrollArea.clientHeight) return;
            event.preventDefault();
            const unit = event.deltaMode === 1 ? 16 : 1;
            setView(current => ({
                ...current,
                x: current.x - (event.shiftKey && !event.deltaX ? event.deltaY : event.deltaX) * unit,
                y: current.y - (event.shiftKey ? 0 : event.deltaY) * unit,
            }));
        }
        element.addEventListener('wheel', wheel, { passive: false });
        return () => element.removeEventListener('wheel', wheel);
    }, [viewport, zoomAt]);

    function endPan(event) {
        if (pan.current?.id !== event.pointerId) return;
        pan.current = null;
        setPanning(false);
    }

    const arrows = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
    return {
        view, panning, zoomBy, fitAll, showPosition,
        handlers: {
            onPointerDown(event) {
                if (event.button !== 0 || event.isPrimary === false
                    || !event.target.hasAttribute('data-pan-surface') || pan.current) return;
                event.currentTarget.setPointerCapture(event.pointerId);
                pan.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
                setPanning(true);
            },
            onPointerMove(event) {
                const previous = pan.current;
                if (previous?.id !== event.pointerId) return;
                if (event.pointerType === 'mouse' && !(event.buttons & 1)) {
                    endPan(event);
                    return;
                }
                const x = event.clientX - previous.x;
                const y = event.clientY - previous.y;
                pan.current = { ...previous, x: event.clientX, y: event.clientY };
                setView(current => ({ ...current, x: current.x + x, y: current.y + y }));
            },
            onPointerUp: endPan,
            onPointerCancel: endPan,
            onLostPointerCapture: endPan,
            onKeyDown(event) {
                if (event.target !== event.currentTarget) return;
                const direction = arrows[event.key];
                if (!direction) return;
                event.preventDefault();
                setView(current => ({ ...current, x: current.x + direction[0] * 80, y: current.y + direction[1] * 80 }));
            },
            onFocusCapture(event) {
                if (event.target === event.currentTarget || !event.target.matches(':focus-visible')) return;
                const viewportBounds = event.currentTarget.getBoundingClientRect();
                const area = viewArea(event.currentTarget);
                const left = viewportBounds.left + area.left;
                const top = viewportBounds.top + area.top;
                const target = event.target.getBoundingClientRect();
                if (target.left >= left && target.right <= left + area.width
                    && target.top >= top && target.bottom <= top + area.height) return;
                const x = left + (area.width - target.left - target.right) / 2;
                const y = top + (area.height - target.top - target.bottom) / 2;
                setView(current => ({ ...current, x: current.x + x, y: current.y + y }));
            },
        },
    };
}
