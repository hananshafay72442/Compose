import { useEffect, useRef, useState } from 'react';
import { api } from '../../api';

export default function useLibraryResources(path, revision) {
    const [snapshot, setSnapshot] = useState(null);
    const [failure, setFailure] = useState(null);
    const [pageLoading, setPageLoading] = useState(null);
    const pagination = useRef(null);
    const key = `${path}:${revision}`;

    useEffect(() => {
        const controller = new AbortController();
        api(path, { signal: controller.signal }).then(data => {
            if (!controller.signal.aborted) { setSnapshot({ key, data }); setFailure(null); }
        }).catch(error => {
            if (!controller.signal.aborted) setFailure({ key, message: error.message });
        });
        return () => { controller.abort(); pagination.current?.abort(); };
    }, [path, key]);

    const data = snapshot?.key === key ? snapshot.data : null;
    async function loadMore() {
        if (!data || data.nextOffset == null || pageLoading === key) return;
        const controller = new AbortController();
        pagination.current = controller;
        setPageLoading(key);
        try {
            const result = await api(`${path}&offset=${data.nextOffset}`, { signal: controller.signal });
            if (!controller.signal.aborted) { setFailure(null); setSnapshot(previous => previous?.key !== key ? previous : {
                key, data: { ...result, resources: [...previous.data.resources, ...result.resources.filter(row => !previous.data.resources.some(item => item.id === row.id))] },
            }); }
        } catch (error) {
            if (!controller.signal.aborted) setFailure({ key, message: error.message });
        } finally { setPageLoading(previous => previous === key ? null : previous); }
    }
    return { data, folders: snapshot?.data.folders || [], error: failure?.key === key ? failure.message : '', loadMore, more: pageLoading === key };
}
