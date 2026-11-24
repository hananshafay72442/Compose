import { useRef, useState } from 'react';

const minimum = 280;
const maximum = 4000;
const constrain = height => Math.min(maximum, Math.max(minimum, Math.round(height)));

export default function useBoardSize(roomId, board) {
    const storageKey = `compose:visual-board-height:${roomId}`;
    const drag = useRef(null);
    const [height, setHeight] = useState(() => {
        try {
            const saved = Number(localStorage.getItem(storageKey));
            if (Number.isFinite(saved) && saved >= minimum) return constrain(saved);
        } catch {
            // Resizing still works when storage is unavailable.
        }
        return null;
    });

    function save(next) {
        setHeight(next);
        try {
            if (next === null) localStorage.removeItem(storageKey);
            else localStorage.setItem(storageKey, String(next));
        } catch {
            // The current view can still use this size.
        }
    }

    function adjust(delta) {
        save(constrain(board.current.getBoundingClientRect().height + delta));
    }

    return {
        height, maximum,
        grow: () => adjust(240),
        fit: () => save(null),
        handle: {
            onPointerDown(event) {
                if (event.button !== 0 || drag.current) return;
                event.currentTarget.setPointerCapture(event.pointerId);
                const { bottom } = board.current.getBoundingClientRect();
                drag.current = { pointerId: event.pointerId, offset: event.clientY - bottom, next: height };
            },
            onPointerMove(event) {
                const gesture = drag.current;
                if (gesture?.pointerId !== event.pointerId) return;
                const top = board.current.getBoundingClientRect().top;
                gesture.next = constrain(event.clientY - top - gesture.offset);
                setHeight(gesture.next);
                const grip = event.currentTarget;
                requestAnimationFrame(() => {
                    if (drag.current === gesture) grip.scrollIntoView({ block: 'nearest', inline: 'nearest' });
                });
            },
            onPointerUp(event) {
                if (drag.current?.pointerId !== event.pointerId) return;
                save(drag.current.next);
                drag.current = null;
            },
            onLostPointerCapture(event) {
                if (drag.current?.pointerId !== event.pointerId) return;
                save(drag.current.next);
                drag.current = null;
            },
            onKeyDown(event) {
                const step = event.shiftKey ? 120 : 30;
                if (['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'].includes(event.key)) {
                    event.preventDefault();
                    adjust(event.key === 'ArrowUp' || event.key === 'ArrowRight' ? step : -step);
                } else if (event.key === 'Home') {
                    event.preventDefault();
                    save(null);
                } else if (event.key === 'End') {
                    event.preventDefault();
                    save(maximum);
                }
            },
        },
    };
}
