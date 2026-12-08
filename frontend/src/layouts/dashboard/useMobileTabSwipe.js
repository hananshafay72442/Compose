import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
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

// React mounts at most one incoming page. Drag frames only update compositor transforms.
export default function useMobileTabSwipe(viewport) {
    const { pathname } = useLocation();
    const navigate = useNavigate();
    const [preview, setPreview] = useState(null);
    const suppressUntil = useRef(0);

    useEffect(() => {
        const element = viewport.current;
        const index = mobileTabs.findIndex(tab => tab.to === pathname);
        if (!element || index < 0) return;
        const bar = document.querySelector('[data-mobile-bottom-nav]');
        const indicator = bar?.querySelector('[data-tab-indicator]');
        let gesture = null, frame = 0, offset = 0, neighbor = null, busy = false, alive = true;
        let run = 0;
        let animations = [];
        const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
        const panels = () => [...element.querySelectorAll('[data-tab-panel]')];

        function clearMotion() {
            cancelAnimationFrame(frame);
            animations.forEach(animation => animation.cancel());
            animations = [];
            panels().forEach(panel => { panel.style.removeProperty('transform'); panel.style.removeProperty('will-change'); });
            indicator?.style.removeProperty('transform');
            delete element.dataset.swiping;
            if (bar) delete bar.dataset.swiping;
        }
        function showNeighbor(next) {
            if (neighbor === next) return;
            neighbor = next;
            flushSync(() => setPreview(mobileTabs[next] ? { from: pathname, index: next } : null));
        }
        function paint() {
            frame = 0;
            if (reduced()) return;
            const width = element.clientWidth;
            panels().forEach(panel => {
                const position = Number(panel.dataset.tabPanel);
                const base = position === index ? 0 : Math.sign(position - index) * width;
                panel.style.transform = `translate3d(${base + offset}px,0,0)`;
                panel.style.willChange = 'transform';
            });
            if (indicator) indicator.style.transform = `translateX(${(index - offset / width) * 100}%)`;
        }
        async function settle(next) {
            const ticket = ++run;
            busy = true;
            gesture = null;
            cancelAnimationFrame(frame);
            const width = element.clientWidth;
            const finish = next === index ? 0 : Math.sign(index - next) * width;
            const duration = reduced() ? 0 : Math.min(320, Math.max(180, 320 * Math.abs(finish - offset) / width));
            const options = { duration, easing: 'cubic-bezier(.22,.75,.25,1)', fill: 'forwards' };
            const animate = (node, from, to) => {
                if (node) animations.push(node.animate([{ transform: from }, { transform: to }], options));
            };
            panels().forEach(panel => {
                const position = Number(panel.dataset.tabPanel);
                const base = position === index ? 0 : Math.sign(position - index) * width;
                animate(panel, `translate3d(${base + offset}px,0,0)`, `translate3d(${base + finish}px,0,0)`);
            });
            animate(indicator, `translateX(${(index - offset / width) * 100}%)`, `translateX(${next * 100}%)`);
            await Promise.all(animations.map(animation => animation.finished.catch(() => {})));
            if (!alive || ticket !== run) return;
            if (next !== index) {
                // The incoming component keeps its key and state when its URL becomes active.
                navigate(mobileTabs[next].to, { flushSync: true, preventScrollReset: true });
            }
            clearMotion();
            offset = 0; neighbor = null; busy = false;
            setPreview(null);
        }
        function abort() {
            run += 1;
            gesture = null;
            clearMotion();
            offset = 0; neighbor = null; busy = false;
            setPreview(null);
        }
        function start(event) {
            gesture = null;
            if (busy || event.touches.length !== 1 || event.defaultPrevented || window.visualViewport?.scale > 1.05) return;
            const touch = event.touches[0];
            if (touch.clientX < 24 || touch.clientX > innerWidth - 24 || ownsGesture(event.target, element)) return;
            gesture = { id: touch.identifier, x: touch.clientX, y: touch.clientY, at: performance.now(), horizontal: false,
                lastX: touch.clientX, lastAt: performance.now(), velocity: 0 };
        }
        function move(event) {
            if (!gesture) return;
            if (event.touches.length !== 1 || event.defaultPrevented) { cancel(); return; }
            const touch = event.touches[0];
            const dx = touch.clientX - gesture.x, dy = touch.clientY - gesture.y;
            const now = performance.now();
            if (!gesture.horizontal) {
                if (Math.max(Math.abs(dx), Math.abs(dy)) < 10) return;
                if (Math.abs(dx) <= Math.abs(dy) * 1.35 || now - gesture.at > 650) { gesture = null; return; }
                gesture.horizontal = true;
                element.dataset.swiping = 'true';
                if (bar) bar.dataset.swiping = 'true';
            }
            if (event.cancelable) event.preventDefault();
            suppressUntil.current = now + 450;
            const elapsed = now - gesture.lastAt;
            if (elapsed > 0) gesture.velocity = (touch.clientX - gesture.lastX) / elapsed;
            gesture.lastAt = now; gesture.lastX = touch.clientX;
            const next = index + (dx < 0 ? 1 : -1);
            showNeighbor(next);
            offset = mobileTabs[next] ? Math.max(-element.clientWidth, Math.min(element.clientWidth, dx)) : Math.sign(dx) * Math.min(32, Math.abs(dx) * .18);
            if (!frame) frame = requestAnimationFrame(paint);
        }
        function end(event) {
            const current = gesture;
            gesture = null;
            if (!current?.horizontal) return;
            if (event.touches.length) { settle(index); return; }
            const touch = [...event.changedTouches].find(item => item.identifier === current.id);
            if (!touch) { settle(index); return; }
            const now = performance.now();
            const path = mobileSwipeTarget(pathname, { dx: touch.clientX - current.x, dy: touch.clientY - current.y,
                duration: now - current.at, width: element.clientWidth, velocity: now - current.lastAt < 100 ? current.velocity : 0 });
            settle(path ? mobileTabs.findIndex(tab => tab.to === path) : index);
        }
        function cancel() { if (gesture?.horizontal) settle(index); else gesture = null; }
        function click(event) {
            if (event.detail !== 0 && performance.now() < suppressUntil.current) { event.preventDefault(); event.stopPropagation(); }
        }
        function tabClick(event) {
            const link = event.target.closest('a');
            if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.defaultPrevented) return;
            const next = mobileTabs.findIndex(tab => tab.to === new URL(link.href).pathname);
            if (next < 0 || next === index || Math.abs(next - index) !== 1) return;
            event.preventDefault();
            if (busy) return;
            showNeighbor(next);
            element.dataset.swiping = 'true';
            if (bar) bar.dataset.swiping = 'true';
            settle(next);
        }
        element.addEventListener('touchstart', start, { passive: true });
        element.addEventListener('touchmove', move, { passive: false });
        element.addEventListener('touchend', end, { passive: true });
        element.addEventListener('touchcancel', cancel, { passive: true });
        element.addEventListener('click', click, true);
        bar?.addEventListener('click', tabClick);
        window.addEventListener('resize', abort);
        window.addEventListener('blur', abort);
        return () => {
            alive = false;
            run += 1;
            clearMotion();
            element.removeEventListener('touchstart', start);
            element.removeEventListener('touchmove', move);
            element.removeEventListener('touchend', end);
            element.removeEventListener('touchcancel', cancel);
            element.removeEventListener('click', click, true);
            bar?.removeEventListener('click', tabClick);
            window.removeEventListener('resize', abort);
            window.removeEventListener('blur', abort);
        };
    }, [pathname, navigate, viewport]);

    return preview?.from === pathname ? preview.index : null;
}
