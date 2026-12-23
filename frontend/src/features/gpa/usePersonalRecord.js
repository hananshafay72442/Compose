import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../api';

// Serialize saves so typing while a request is in flight cannot roll a later mark back.
export default function usePersonalRecord(root, initial) {
    const [personal, setPersonal] = useState(initial);
    const [status, setStatus] = useState('');
    const [error, setError] = useState(null);
    const queue = useRef({ version: initial.version });

    const flush = useCallback(async () => {
        const q = queue.current;
        clearTimeout(q.timer);
        if (q.saving || !q.pending) return;
        q.saving = true;
        setError(null);
        setStatus('Saving…');
        try {
            while (q.pending) {
                const next = q.pending;
                const result = await api(root + '/personal', { method: 'PUT', body: { ...next, version: q.version } });
                q.version = result.version;
                if (q.pending === next) q.pending = null;
            }
            setStatus('Saved');
        } catch (err) {
            setStatus('Unsaved');
            setError(err);
        } finally {
            q.saving = false;
        }
    }, [root]);

    useEffect(() => {
        const save = () => { if (document.hidden) flush(); };
        document.addEventListener('visibilitychange', save);
        return () => {
            document.removeEventListener('visibilitychange', save);
            flush();
        };
    }, [flush]);

    function change(record, immediate = false) {
        setPersonal(record);
        setStatus('Saving…');
        const q = queue.current;
        clearTimeout(q.timer);
        q.pending = record;
        if (immediate) flush();
        else q.timer = setTimeout(flush, 600);
    }
    return { personal, status, error, change, flush };
}
