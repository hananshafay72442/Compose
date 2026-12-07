import { FOLD_DURATION } from './startupMarkup.js';

// The splash is outside React so it can render before the JS bundle.
// Dismiss after initial content is ready, or immediately for a route error.
export function finishStartup(doc = document) {
    const splash = doc.getElementById('compose-startup');
    if (!splash || splash.hasAttribute('data-ready')) return;
    const html = doc.documentElement;
    if (!html.hasAttribute('data-compose-starting')) {
        splash.remove();
        return;
    }
    splash.setAttribute('data-ready', '');
    splash.setAttribute('aria-hidden', 'true');
    splash.inert = true;
    const remove = () => {
        splash.remove();
        html.removeAttribute('data-compose-starting');
        doc.defaultView?.dispatchEvent?.(new Event('compose:startup-finished'));
    };
    if (doc.defaultView?.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        remove();
        return;
    }
    // Fade out once readiness has been established.
    splash.addEventListener('transitionend', event => {
        if (event.target === splash && event.propertyName === 'opacity') remove();
    });
    doc.defaultView.setTimeout(remove, 160);
}

// Initial launch only; subsequent navigation and background sync never restart it.
export const STARTUP_TIMEOUT = 15000;
const pendingSelector = '[data-startup-pending="true"], .compose-skeleton, .compose-skeleton-bar, [aria-busy="true"]';
export function initialContentPending(root) {
    if (!root || root.querySelector(pendingSelector)) return true;
    return Array.from(root.querySelectorAll('img:not([loading="lazy"])')).some(image=>!image.complete);
}

export function waitForStartup(doc = document) {
    const splash = doc.getElementById('compose-startup');
    if (!splash || splash.hasAttribute('data-ready')) return () => {};
    if (!doc.documentElement.hasAttribute('data-compose-starting')) {
        finishStartup(doc);
        return () => {};
    }
    const win = doc.defaultView;
    const now = () => win.performance.now();
    const began = Number(splash.dataset.startedAt);
    const start = Number.isFinite(began) ? began : now();
    const reduce = win.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let timer, stopped = false, clearChecks = 0;
    function check() {
        if (stopped || !doc.getElementById('compose-startup') || splash.hasAttribute('data-ready')) return;
        const elapsed = now()-start;
        const failure = doc.querySelector('dialog[open][aria-label="Connection interrupted"]') || doc.querySelector('#root [data-error-code]');
        if (failure || elapsed >= STARTUP_TIMEOUT) { finishStartup(doc); return; }
        // While the animation plays, avoid repeated full-document readiness
        // scans. Route errors and the safety deadline still take precedence.
        if (!reduce && elapsed < FOLD_DURATION) {
            timer=win.setTimeout(check, Math.min(250, FOLD_DURATION-elapsed));
            return;
        }
        const busy = initialContentPending(doc.getElementById('root'));
        clearChecks = busy ? 0 : clearChecks+1;
        if (clearChecks>=2) { finishStartup(doc); return; }
        timer=win.setTimeout(check, 80);
    }
    timer=win.setTimeout(check, 0);
    return ()=>{stopped=true;win.clearTimeout(timer);};
}
