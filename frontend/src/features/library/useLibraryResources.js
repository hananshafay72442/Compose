import { useEffect, useRef, useState } from 'react';
import { api } from '../../api';

const CACHE_TTL = 30_000;
const CACHE_LIMIT = 24;
const EMPTY_FOLDERS = [];

function openListing(cache, key, scope) {
    const entry = cache.pages.get(key);
    return {
        key,
        data: entry && Date.now() - entry.savedAt < CACHE_TTL ? entry.data : null,
        folders: cache.scope === scope ? cache.folders : EMPTY_FOLDERS,
        error: '',
    };
}

function rememberListing(cache, key, scope, data, savedAt = Date.now()) {
    if (cache.scope !== scope) {
        cache.pages.clear();
        cache.scope = scope;
    }
    cache.folders = data.folders;
    cache.pages.delete(key);
    cache.pages.set(key, { data, savedAt });
    if (cache.pages.size > CACHE_LIMIT) cache.pages.delete(cache.pages.keys().next().value);
}

export default function useLibraryResources(path, scope, cache) {
    const key = path ? JSON.stringify([scope, path]) : null;
    const [listing, setListing] = useState(() => openListing(cache, key, scope));
    const [pageLoading, setPageLoading] = useState(null);
    const pagination = useRef(null);

    // A route or filter change must pick its own snapshot before the browser paints.
    if (listing.key !== key) setListing(openListing(cache, key, scope));

    const { data, folders, error } = listing;
    useEffect(() => {
        if (!path) return;
        const controller = new AbortController();
        const cached = openListing(cache, key, scope);
        if (!cached.data) {
            api(path, { signal: controller.signal }).then(result => {
                if (controller.signal.aborted) return;
                rememberListing(cache, key, scope, result);
                setListing({ key, data: result, folders: result.folders, error: '' });
            }).catch(failure => {
                if (!controller.signal.aborted)
                    setListing(previous => ({ ...previous, error: failure.message }));
            });
        } else {
            // The TTL can expire between rendering the navigation and running this effect.
            setListing(previous => previous.data === cached.data ? previous : cached);
        }
        return () => {
            controller.abort();
            pagination.current?.abort();
        };
    }, [path, key, scope, cache]);

    async function loadMore() {
        if (!path || !data || data.nextOffset == null) return;
        if (pagination.current && !pagination.current.signal.aborted) return;
        const controller = new AbortController();
        const savedAt = cache.pages.get(key)?.savedAt;
        pagination.current = controller;
        setPageLoading({ key, controller });
        try {
            const result = await api(`${path}&offset=${data.nextOffset}`, { signal: controller.signal });
            if (controller.signal.aborted) return;
            const ids = new Set(data.resources.map(row => row.id));
            const merged = { ...result, resources: [...data.resources, ...result.resources.filter(row => !ids.has(row.id))] };
            rememberListing(cache, key, scope, merged, savedAt);
            setListing({ key, data: merged, folders: merged.folders, error: '' });
        } catch (failure) {
            if (!controller.signal.aborted)
                setListing(previous => ({ ...previous, error: failure.message }));
        } finally {
            if (pagination.current === controller) pagination.current = null;
            setPageLoading(previous => previous?.controller === controller ? null : previous);
        }
    }

    return { data, folders: data?.folders || folders, error, loadMore, more: pageLoading?.key === key && !pageLoading.controller.signal.aborted };
}
