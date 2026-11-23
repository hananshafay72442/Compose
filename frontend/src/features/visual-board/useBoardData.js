import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../api';

export default function useBoardData(path, revision) {
    const [result, setResult] = useState(null);
    const [error, setError] = useState('');
    const pending = useRef(null);

    const refresh = useCallback(() => {
        pending.current?.abort();
        const controller = new AbortController();
        pending.current = controller;
        return api(path, { signal: controller.signal }).then(data => {
            if (!controller.signal.aborted) {
                setResult(data);
                setError('');
            }
        }, err => {
            if (!controller.signal.aborted) {
                if ([401, 403, 404].includes(err.status)) setResult(null);
                setError(err.message);
            }
        });
    }, [path]);

    useEffect(() => {
        refresh();
        const timer = setInterval(() => {
            if (!document.hidden) refresh();
        }, 15000);
        const onVisible = () => { if (!document.hidden) refresh(); };
        document.addEventListener('visibilitychange', onVisible);
        return () => {
            pending.current?.abort();
            clearInterval(timer);
            document.removeEventListener('visibilitychange', onVisible);
        };
    }, [refresh, revision]);

    return { result, error, refresh };
}
