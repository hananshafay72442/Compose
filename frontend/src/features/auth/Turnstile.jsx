import { useEffect, useRef, useState } from 'react';
import { turnstileStatus } from './authApi';
import styles from './AuthForm.module.css';

let scriptPromise;
function loadScript() {
    if (window.turnstile?.render) return Promise.resolve(window.turnstile);
    if (!scriptPromise) {
        scriptPromise = new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
            script.async = true;
            let timeout;
            function fail() {
                clearTimeout(timeout); script.remove();
                reject(new Error('Security verification could not load. Check your connection or content blocker.'));
            }
            script.onerror = fail;
            script.onload = () => {
                if (!window.turnstile?.render) { fail(); return; }
                clearTimeout(timeout); resolve(window.turnstile);
            };
            timeout = setTimeout(fail, 15000);
            document.head.appendChild(script);
        }).catch(error => { scriptPromise = null; throw error; });
    }
    return scriptPromise;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useTurnstile(action) {
    const [state, setState] = useState({ ready: false, token: null });
    const [revision, setRevision] = useState(0);
    const valid = state.action === action && state.revision === revision;
    const callback = useRef(null);
    callback.current = setState;
    return {
        ready: valid && state.ready,
        token: valid ? state.token : null,
        reset: () => setRevision(value => value + 1),
        widget: action ? <Turnstile key={action + ':' + revision} action={action} revision={revision} report={callback} /> : null,
    };
}

function Turnstile({ action, revision, report }) {
    const container = useRef(null);
    const [error, setError] = useState('');
    const [retry, setRetry] = useState(0);
    useEffect(() => {
        let alive = true, widget, api;
        const abort = new AbortController();
        const publish = (ready, token = null) => { if (alive) report.current({ action, revision, ready, token }); };
        const fail = message => { if (alive) { publish(false); setError(message); } };
        publish(false); setError('');
        async function start() {
            try {
                const config = await turnstileStatus(abort.signal);
                if (!alive) return;
                if (!config.enabled) { publish(true); return; }
                if (!config.siteKey) throw new Error('Security verification is unavailable.');
                api = await loadScript();
                if (!alive) return;
                widget = api.render(container.current, {
                    sitekey: config.siteKey, action, appearance: 'interaction-only',
                    theme: 'auto', size: 'flexible', 'response-field': false,
                    callback: token => { if (alive) { setError(''); publish(true, token); } },
                    'expired-callback': () => { publish(false); if (alive && widget != null) api.reset(widget); },
                    'timeout-callback': () => fail('Security verification timed out. Try again.'),
                    'error-callback': () => fail('Security verification failed. Try again.'),
                });
            } catch (err) { if (alive) fail(err.message || 'Security verification is unavailable.'); }
        }
        start();
        return () => { alive = false; abort.abort(); if (widget != null) api.remove(widget); };
    }, [action, revision, report, retry]);
    return <><div ref={container} aria-label="Security verification" />
        {error && <p className={styles.error} role="alert">{error} <button type="button" onClick={() => setRetry(value => value + 1)}>Retry verification</button></p>}
    </>;
}
