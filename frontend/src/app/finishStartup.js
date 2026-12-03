// The splash is outside React so it can render before the JS bundle.
// Dismiss only when a real route (or its error boundary) commits.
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
    };
    if (doc.defaultView?.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        remove();
        return;
    }
    // Never wait for the sweep: the route is immediately interactive.
    splash.addEventListener('transitionend', event => {
        if (event.target === splash && event.propertyName === 'opacity') remove();
    });
    doc.defaultView.setTimeout(remove, 160);
}
