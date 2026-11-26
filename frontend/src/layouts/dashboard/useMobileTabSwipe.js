import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { mobileTabs, mobileSwipeTarget } from './mobileTabs';

const controls = 'input,textarea,select,button,label,form,summary,video,audio,canvas,[contenteditable]:not([contenteditable="false"]),[role="slider"],[role="tablist"],[draggable="true"],[data-tab-swipe-ignore]';

function ownsGesture(target, container) {
    if (target.closest(controls) || document.querySelector('dialog[open],[aria-modal="true"]')) return true;
    for (let node = target; node && node !== container; node = node.parentElement) {
        if (node.scrollWidth > node.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(node).overflowX)) return true;
    }
    return !window.getSelection()?.isCollapsed;
}

export default function useMobileTabSwipe(main, enabled) {
    const { pathname } = useLocation();
    const navigate = useNavigate();
    const transition = useRef(null);
    const suppressUntil = useRef(0);

    useEffect(() => () => {
        transition.current?.skipTransition();
        main.current?.style.removeProperty('view-transition-name');
        delete document.documentElement.dataset.mobileTabDirection;
    }, [main]);

    useEffect(() => {
        const index = mobileTabs.findIndex(tab => tab.to === pathname);
        const element = main.current;
        if (!enabled || index < 0 || !element) return;
        let gesture = null;

        function openTab(path, direction) {
            const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
            const root = document.documentElement;
            async function update() {
                await navigate(path, { flushSync: true });
                window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
                element.scrollTop = 0;
                // Capture after the tab's active indicator has rendered as well.
                await new Promise(resolve => requestAnimationFrame(resolve));
            }
            if (!document.startViewTransition || reduced || root.matches('.theme-rippling,.palette-rippling')) {
                Promise.resolve(update()).then(() => {
                    if (!reduced) element.animate?.([{ opacity: .6 }, { opacity: 1 }], { duration: 150 });
                });
                return;
            }
            element.style.viewTransitionName = 'dashboard-tab';
            root.dataset.mobileTabDirection = direction;
            const current = document.startViewTransition(update);
            transition.current = current;
            current.ready.catch(() => {});
            current.finished.catch(() => {}).finally(() => {
                if (transition.current !== current) return;
                transition.current = null;
                element.style.removeProperty('view-transition-name');
                delete root.dataset.mobileTabDirection;
            });
        }

        function start(event) {
            gesture = null;
            if (event.touches.length !== 1 || transition.current || event.defaultPrevented || window.visualViewport?.scale > 1.05) return;
            const touch = event.touches[0];
            // Leave browser back/forward edge gestures alone.
            if (touch.clientX < 24 || touch.clientX > innerWidth - 24 || ownsGesture(event.target, element)) return;
            gesture = { id: touch.identifier, x: touch.clientX, y: touch.clientY, at: performance.now(), horizontal: false };
        }
        function move(event) {
            if (!gesture) return;
            if (event.touches.length !== 1 || event.defaultPrevented) { gesture = null; return; }
            const touch = event.touches[0];
            const dx = touch.clientX - gesture.x, dy = touch.clientY - gesture.y;
            if (!gesture.horizontal) {
                if (Math.max(Math.abs(dx), Math.abs(dy)) < 12) return;
                const next = index + (dx < 0 ? 1 : -1);
                if (Math.abs(dx) <= Math.abs(dy) * 1.35 || !mobileTabs[next]) { gesture = null; return; }
                gesture.horizontal = true;
            }
            if (event.cancelable) event.preventDefault();
            suppressUntil.current = performance.now() + 450;
        }
        function end(event) {
            const current = gesture;
            gesture = null;
            if (!current?.horizontal || event.touches.length) return;
            const touch = [...event.changedTouches].find(item => item.identifier === current.id);
            if (!touch) return;
            const path = mobileSwipeTarget(pathname, { dx: touch.clientX - current.x, dy: touch.clientY - current.y,
                duration: performance.now() - current.at, width: element.clientWidth });
            if (path) openTab(path, touch.clientX < current.x ? 'next' : 'previous');
        }
        function cancel() { gesture = null; }
        function click(event) {
            if (event.detail !== 0 && performance.now() < suppressUntil.current) {
                event.preventDefault();
                event.stopPropagation();
            }
        }
        element.addEventListener('touchstart', start, { passive: true });
        element.addEventListener('touchmove', move, { passive: false });
        element.addEventListener('touchend', end, { passive: true });
        element.addEventListener('touchcancel', cancel, { passive: true });
        element.addEventListener('click', click, true);
        return () => {
            element.removeEventListener('touchstart', start);
            element.removeEventListener('touchmove', move);
            element.removeEventListener('touchend', end);
            element.removeEventListener('touchcancel', cancel);
            element.removeEventListener('click', click, true);
        };
    }, [enabled, main, navigate, pathname]);
}
