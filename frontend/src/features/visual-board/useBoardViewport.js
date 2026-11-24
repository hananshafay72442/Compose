import { useCallback, useEffect, useRef, useState } from 'react';
import { cardWidth } from './boardLayout';

const initialView = { x: 0, y: 0, zoom: 1 };
const minZoom = 0.000001;
const maxZoom = 2.5;

function scaleView(current, zoom, x, y) {
    const scale = zoom / current.zoom;
    return { x: x - (x - current.x) * scale, y: y - (y - current.y) * scale, zoom };
}

export default function useBoardViewport(viewport) {
    const [view, setView] = useState(initialView);
    const [panning, setPanning] = useState(false);
    const pan = useRef(null);

    const zoomAt = useCallback((factor, x, y) => {
        setView(current => scaleView(current, Math.max(minZoom, Math.min(maxZoom, current.zoom * factor)), x, y));
    }, []);

    function zoomBy(factor) {
        zoomAt(factor, viewport.current.clientWidth / 2, viewport.current.clientHeight / 2);
    }

    const fitAll = useCallback(element => {
        if (!element) return;
        const pins = [...element.querySelectorAll('[data-pin-id]')];
        if (!pins.length) {
            setView(initialView);
            return;
        }
        const left = Math.min(...pins.map(pin => pin.offsetLeft));
        const top = Math.min(...pins.map(pin => pin.offsetTop));
        const right = Math.max(...pins.map(pin => pin.offsetLeft + pin.offsetWidth));
        const bottom = Math.max(...pins.map(pin => pin.offsetTop + pin.offsetHeight));
        const width = right - left || cardWidth;
        const height = bottom - top || 156;
        const zoom = Math.min(1, Math.max(1, element.clientWidth - 48) / width,
            Math.max(1, element.clientHeight - 48) / height);
        setView({
            x: (element.clientWidth - width * zoom) / 2 - left * zoom,
            y: (element.clientHeight - height * zoom) / 2 - top * zoom,
            zoom,
        });
    }, []);

    function showPosition({ x, y }) {
        const element = viewport.current;
        if (!element) return;
        setView(current => ({
            ...current,
            x: element.clientWidth / 2 - (x + cardWidth / 2) * current.zoom,
            y: Math.max(24, element.clientHeight / 2 - 80 * current.zoom) - y * current.zoom,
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

    function positionFeltShade(event, bounds) {
        const { style } = event.currentTarget;
        style.setProperty('--felt-shadow-x', `${event.clientX - bounds.left}px`);
        style.setProperty('--felt-shadow-y', `${event.clientY - bounds.top}px`);
    }

    const arrows = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
    return {
        view, panning, zoomBy, fitAll, showPosition,
        handlers: {
            onPointerDown(event) {
                if (event.button !== 0 || event.isPrimary === false
                    || !event.target.hasAttribute('data-pan-surface') || pan.current) return;
                const bounds = event.currentTarget.getBoundingClientRect();
                event.currentTarget.setPointerCapture(event.pointerId);
                pan.current = { id: event.pointerId, x: event.clientX, y: event.clientY, bounds };
                positionFeltShade(event, bounds);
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
                positionFeltShade(event, previous.bounds);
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
                const area = event.currentTarget.getBoundingClientRect();
                const target = event.target.getBoundingClientRect();
                if (target.left >= area.left && target.right <= area.right
                    && target.top >= area.top && target.bottom <= area.bottom) return;
                const x = (area.left + area.right - target.left - target.right) / 2;
                const y = (area.top + area.bottom - target.top - target.bottom) / 2;
                setView(current => ({ ...current, x: current.x + x, y: current.y + y }));
            },
        },
    };
}
