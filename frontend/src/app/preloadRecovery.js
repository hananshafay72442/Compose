const RELOAD_KEY = 'compose:preload-reload-at';
const RELOAD_INTERVAL = 60000;

export function installPreloadRecovery() {
    function recover(event) {
        if (window.navigator.onLine === false) return;
        try {
            const now = Date.now();
            const previous = Number(window.sessionStorage.getItem(RELOAD_KEY) || 0);
            if (now - previous < RELOAD_INTERVAL) return;
            window.sessionStorage.setItem(RELOAD_KEY, String(now));
        } catch {
            // If storage is blocked, keep the recoverable panel instead of risking a reload loop.
            return;
        }
        event.preventDefault();
        window.location.reload();
    }
    window.addEventListener('vite:preloadError', recover);
    return () => window.removeEventListener('vite:preloadError', recover);
}
