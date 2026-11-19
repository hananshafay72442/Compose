import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../api';
import { useAccount } from '../account/AccountContext';
const cache = new Map();
const pending = new Map();

export function useEvents(roomToken = '', past = false, limit = 50, focus = '') {
    const { user } = useAccount();
    const key = `${user.id}:${roomToken}:${past}:${limit}:${focus}`;
    const [state, setState] = useState(() => ({ key, data: cache.get(key), error: '' }));
    const revision = useRef(0);
    const [attempt, setAttempt] = useState(0);
    const params = new URLSearchParams({ past: String(past), limit: String(limit) });
    if (roomToken) params.set('roomToken', roomToken);
    if (focus) params.set('focus', focus);
    const path = '/events?' + params;
    useEffect(() => {
        const controller = new AbortController();
        let timer, debounce, running = false, again = false;
        async function refresh() {
            if (controller.signal.aborted || pending.has(key)) return;
            if (running) { again = true; return; }
            running = true;
            try {
                const version = revision.current;
                const pages = Math.max(1, Math.ceil((cache.get(key)?.events.length || limit) / limit));
                let data, rows = [];
                for (let page = 0; page < pages; page += 1) {
                    data = await api(path + (page ? '&offset=' + page * limit : ''), { signal: controller.signal });
                    rows = [...rows, ...data.events];
                    if (data.nextOffset == null) break;
                }
                data = { ...data, events: rows };
                if (!controller.signal.aborted && revision.current === version) {
                    cache.set(key, data); setState({ key, data, error: '' });
                }
            } catch (err) {
                if (!controller.signal.aborted) setState(current => ({ key, data: current.key === key ? current.data : null, error: err.message }));
            } finally { running = false; if (again && !controller.signal.aborted) { again = false; debounce = setTimeout(refresh, 150); } }
        }
        const changed = () => { clearTimeout(debounce); debounce = setTimeout(refresh, 150); };
        refresh();
        timer = setInterval(() => { if (!document.hidden) refresh(); }, 30000);
        window.addEventListener('compose:events-changed', changed);
        document.addEventListener('visibilitychange', changed);
        return () => { controller.abort(); clearInterval(timer); clearTimeout(debounce); window.removeEventListener('compose:events-changed', changed); document.removeEventListener('visibilitychange', changed); };
    }, [path, key, attempt, limit]);
    const data = state.key === key ? state.data : cache.get(key);
    const update = useCallback(change => {
        revision.current += 1;
        setState(current => {
        const previous = current.key === key ? current.data : cache.get(key);
        const next = change(previous);
        if (next) cache.set(key, next);
        return { key, data: next, error: '' };
        });
    }, [key]);
    const beginMutation = useCallback(() => {
        pending.set(key, (pending.get(key) || 0) + 1);
        return () => {
            const remaining = (pending.get(key) || 1) - 1;
            if (remaining) pending.set(key, remaining); else pending.delete(key);
            window.dispatchEvent(new Event('compose:events-changed'));
        };
    }, [key]);
    return { data, beginMutation, error: state.key === key ? state.error : '', update, retry: () => setAttempt(value => value + 1), path };
}
