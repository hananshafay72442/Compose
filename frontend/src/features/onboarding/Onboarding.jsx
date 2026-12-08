import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router';
import { useAccount } from '../account/AccountContext';
import ComposeLogo from '../../brand/logo/react/ComposeLogo';
import { dismissalSettings, placeCard, roomSteps, workspaceSteps } from './tourSteps.js';
import styles from './Onboarding.module.css';

const roomPath = /^\/dashboard\/rooms\/[^/]+\/?$/;
const isRoom = path => roomPath.test(path) && !/\/(new|join)\/?$/.test(path);
const fallbackKey = (userId, kind) => 'compose-tour-dismissed:' + userId + ':' + kind;
function readFallback(userId, kind) {
    try { return localStorage.getItem(fallbackKey(userId, kind)) === '1'; } catch { return false; }
}
function writeFallback(userId, kind, value) {
    try {
        if (value) localStorage.setItem(fallbackKey(userId, kind), '1');
        else localStorage.removeItem(fallbackKey(userId, kind));
    } catch { /* Storage may be unavailable; the server preference is authoritative. */ }
}

function visibleTarget(selectors = []) {
    for (const selector of selectors) {
        for (const el of document.querySelectorAll(selector)) {
            if (el.closest('[aria-hidden="true"],[hidden]')) continue;
            const r = el.getBoundingClientRect();
            const css = getComputedStyle(el);
            if (css.visibility !== 'visible' || !r.width || !r.height) continue;
            const left = Math.max(4, r.left - 4), top = Math.max(4, r.top - 4);
            const right = Math.min(window.innerWidth - 4, r.right + 4);
            const bottom = Math.min(window.innerHeight - 4, r.bottom + 4);
            if (right - left >= 12 && bottom - top >= 12) return { left, top, right, bottom };
        }
    }
    return null;
}

export default function Onboarding({ mobile = false }) {
    const { user, settings, saveSettings } = useAccount();
    const { pathname, search } = useLocation();
    const navigate = useNavigate();
    const requested = new URLSearchParams(search).get('tour');
    const [active, setActive] = useState(null);
    const [dismissed, setDismissed] = useState(false);
    const [error, setError] = useState('');
    const replayRoom = requested === 'room' && pathname === '/dashboard/rooms';

    // Replaying the room tour opts in again and lets the member choose a real room.
    async function enableRoomTour() {
        setError('');
        try {
            await saveSettings({ roomTourSeen: false });
            writeFallback(user.id, 'room', false);
            navigate('/dashboard/rooms', { replace: true });
        } catch { setError('Could not enable the room tour. Please try again.'); }
    }

    useEffect(() => {
        if (!settings || !user?.id || dismissed || active || replayRoom) return;
        const workspace = pathname === '/dashboard' && (requested === 'workspace' ||
            (settings.workspaceTourSeen === false && !readFallback(user.id, 'workspace')));
        const room = isRoom(pathname) && settings.roomTourSeen === false && !readFallback(user.id, 'room');
        if (!workspace && !room) return;
        let frame;
        function check() {
            if (document.documentElement.hasAttribute('data-compose-starting') || document.querySelector('dialog[open]')) return;
            if (workspace && !document.querySelector('[data-tour="room-actions"]')) return;
            if (room && !document.querySelector(mobile
                ? '[data-tour="room-overview"]' : 'nav[aria-label="Room navigation"]')) return;
            setActive(workspace ? 'workspace' : 'room');
        }
        function schedule() { cancelAnimationFrame(frame); frame = requestAnimationFrame(check); }
        const observer = new MutationObserver(schedule);
        observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-compose-starting', 'open'], childList: true, subtree: true });
        schedule();
        return () => { cancelAnimationFrame(frame); observer.disconnect(); };
    }, [settings, user?.id, dismissed, active, mobile, replayRoom, pathname, requested]);

    async function dismiss(skipped) {
        if (!active || dismissed) return;
        const kind = active;
        const values = dismissalSettings(kind, skipped, requested === 'workspace');
        setDismissed(true);
        setActive(null);
        // Close immediately even if offline; keep a local fallback if persistence fails.
        for (const key of Object.keys(values)) writeFallback(user.id, key === 'roomTourSeen' ? 'room' : 'workspace', true);
        if (requested === 'workspace') {
            const query = new URLSearchParams(search);
            query.delete('tour');
            navigate({ pathname, search: query.toString() ? '?' + query.toString() : '' }, { replace: true });
        }
        try {
            await saveSettings(values);
            for (const key of Object.keys(values)) writeFallback(user.id, key === 'roomTourSeen' ? 'room' : 'workspace', false);
        } catch {
            setError('Tutorial dismissed on this device. Could not sync your preference to your account.');
        }
    }

    return <>
        {replayRoom && settings && <div className={styles.notice} role="status">
            <span>Enable the tutorial, then open any room.</span>
            <button type="button" onClick={enableRoomTour}>Enable room tour</button>
            <button type="button" onClick={() => navigate('/dashboard/rooms', { replace: true })}>Cancel</button>
        </div>}
        {error && <div className={styles.notice} role="status">{error}<button type="button" onClick={() => setError('')}>Dismiss</button></div>}
        {active && <SpotlightTour key={active} kind={active} onDismiss={dismiss} />}
    </>;
}

function SpotlightTour({ kind, onDismiss }) {
    const steps = kind === 'room' ? roomSteps : workspaceSteps;
    const [index, setIndex] = useState(0);
    const dialog = useRef(null), card = useRef(null), ring = useRef(null), title = useRef(null);
    const headingId = useId(), descriptionId = useId();
    const outside = useRef(false);
    const step = steps[index];

    useLayoutEffect(() => {
        const el = dialog.current;
        const opener = document.activeElement;
        el.showModal();
        return () => {
            el.close();
            if (opener?.isConnected) opener.focus({ preventScroll: true });
        };
    }, []);

    useLayoutEffect(() => {
        const panel = card.current, spotlight = ring.current;
        function layout() {
            const target = visibleTarget(step.targets);
            const viewport = { width: window.innerWidth, height: window.innerHeight };
            const bounds = panel.getBoundingClientRect();
            const position = placeCard(target, bounds, viewport);
            Object.assign(panel.style, { left: position.left + 'px', top: position.top + 'px' });
            spotlight.hidden = !target;
            if (target) Object.assign(spotlight.style, { left: target.left + 'px', top: target.top + 'px',
                width: target.right - target.left + 'px', height: target.bottom - target.top + 'px' });
        }
        layout();
        title.current?.focus({ preventScroll: true });
        const resize = new ResizeObserver(layout);
        resize.observe(panel);
        window.addEventListener('resize', layout);
        window.addEventListener('scroll', layout, true);
        return () => { resize.disconnect(); window.removeEventListener('resize', layout); window.removeEventListener('scroll', layout, true); };
    }, [step]);

    return createPortal(<dialog ref={dialog} className={styles.overlay} aria-labelledby={headingId} aria-describedby={descriptionId}
        onCancel={event => { event.preventDefault(); onDismiss(true); }}
        onPointerDown={event => { outside.current = event.target === dialog.current; }}
        onPointerCancel={() => { outside.current = false; }}
        onClick={event => { if (outside.current && event.target === dialog.current) onDismiss(true); }}>
        <div className={styles.spotlight} ref={ring} aria-hidden="true" hidden />
        <section className={styles.card} ref={card}>
            {!step.targets && <div className={styles.brand}><ComposeLogo width={70} label="" /></div>}
            <div className={styles.progress} aria-hidden="true">{steps.map((_, i) => <span key={i} data-filled={i <= index} />)}</div>
            <p className={styles.eyebrow}>{kind === 'room' ? 'Room tour' : 'Workspace tour'} · {index + 1} of {steps.length}</p>
            <h2 id={headingId} tabIndex={-1} ref={title}>{step.title}</h2>
            <p id={descriptionId} className={styles.description}>{step.description}</p>
            <div className={styles.controls}>
                <button type="button" className={styles.skip} onClick={() => onDismiss(true)}>Skip tour</button>
                <div className={styles.nextGroup}>
                    {index > 0 && <button type="button" className={styles.back} onClick={() => setIndex(i => i - 1)}>Back</button>}
                    <button type="button" className={styles.next} onClick={() => index === steps.length - 1 ? onDismiss(false) : setIndex(i => i + 1)}>
                        {index === steps.length - 1 ? 'Finish' : index === 0 ? 'Get started' : 'Next'} <span aria-hidden="true">→</span>
                    </button>
                </div>
            </div>
            <p className={styles.hint}>Tap outside to dismiss anytime.</p>
        </section>
    </dialog>, document.body);
}
