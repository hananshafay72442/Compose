import { useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { messagingApi } from '../services/messagingApi';

export function useRoomMessages(roomId, groupId, onWorkspaceChange) {
  const api = useMemo(() => messagingApi(roomId, groupId), [roomId, groupId]);
  const [status, setStatus] = useState('connecting');
  const onWorkspaceChangeRef = useRef(onWorkspaceChange);
  useEffect(() => { onWorkspaceChangeRef.current = onWorkspaceChange; }, [onWorkspaceChange]);
  const [messages, setMessages] = useState([]);
  const [pending, setPending] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const active = useRef(false);
  const revision = useRef(0);
  const pages = useRef(1);

  useEffect(() => {
    active.current = true;
    const controller = new AbortController();
    let stopped = false;
    let timer;
    let fetching = false;
    let refreshAgain = false;
    let subscribed = false;
    const socket = io({
      autoConnect: false,
      auth: async callback => {
        try {
          const response = await fetch('/api/auth/csrf', { credentials: 'same-origin', cache: 'no-store' });
          const data = await response.json();
          if (!stopped) callback({ csrfToken: data.csrf_token });
        } catch { if (!stopped) callback({}); }
      },
    });
    async function refresh() {
      if (stopped) return;
      if (fetching) { refreshAgain = true; return; }
      clearTimeout(timer);
      fetching = true;
      const version = revision.current;
      try {
        // Re-fetch loaded pages so deletions and missed updates are reconciled too.
        let before;
        let rows = [];
        let more = false;
        for (let page = 0; page < pages.current; page += 1) {
          const result = await api.history(controller.signal, before);
          rows = [...result.messages, ...rows];
          more = result.hasMore;
          if (!more || !result.messages.length) break;
          before = result.messages[0].id;
        }
        if (!stopped && version === revision.current) {
          setMessages(rows);
          const delivered = new Set(rows.map(message => message.clientId));
          setPending(items => items.filter(item => !delivered.has(item.clientId)));
          setHasMore(more);
          setError('');
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        if (err.status === 401 || err.status === 404) setMessages([]);
        setError(err.message);
      } finally {
        fetching = false;
        if (!stopped) {
          setLoading(false);
          const delay = refreshAgain ? 0 : subscribed ? 15000 : 3000;
          refreshAgain = false;
          timer = setTimeout(refresh, delay);
        }
      }
    }
    socket.on('connect', () => {
      socket.timeout(5000).emit('msg:join', { roomId, groupId }, (err, result) => {
        if (stopped) return;
        subscribed = !err && result?.ok;
        setStatus(subscribed ? 'live' : 'fallback');
        refresh();
      });
    });
    function fallback() { subscribed = false; setStatus('fallback'); refresh(); }
    socket.on('disconnect', fallback);
    socket.on('connect_error', fallback);
    socket.on('msg:changed', change => {
      if (change.roomId !== roomId || change.groupId !== groupId) return;
      refresh();
      onWorkspaceChangeRef.current?.().catch(() => {});
    });
    socket.connect();
    refresh();
    return () => {
      stopped = true;
      active.current = false;
      controller.abort();
      clearTimeout(timer);
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, [api, roomId, groupId]);

  function addMessage(message) {
    revision.current += 1;
    setMessages(items => [...items.filter(item => item.id !== message.id), message].sort((a, b) => a.id - b.id));
  }

  async function sendMessage(body, clientId = crypto.randomUUID()) {
    setPending(items => [...items.filter(item => item.clientId !== clientId), { clientId, body, state: 'sending' }]);
    try {
      const message = await api.send(body, clientId);
      if (!active.current) return;
      addMessage(message);
      setPending(items => items.filter(item => item.clientId !== clientId));
    } catch (err) {
      if (active.current) setPending(items => items.map(item => item.clientId === clientId
        ? { ...item, state: 'failed', error: err.message } : item));
    }
  }

  async function deleteMessage(id) {
    setActionError('');
    try {
      await api.remove(id);
      if (active.current) {
        revision.current += 1;
        setMessages(items => items.filter(item => item.id !== id));
      }
    } catch (err) {
      if (active.current) setActionError(err.message);
    }
  }

  async function uploadFile(file, caption) {
    setUploading(true);
    try {
      const message = await api.upload(file, caption);
      if (active.current) addMessage(message);
    } finally {
      if (active.current) setUploading(false);
    }
  }

  async function downloadFile(file) {
    setActionError('');
    try { await api.download(file); }
    catch (err) { if (active.current) setActionError(err.message); }
  }

  async function loadOlder() {
    if (loadingOlder || !hasMore) return;
    setLoadingOlder(true);
    try {
      const result = await api.history(undefined, messages[0]?.id);
      if (!active.current) return;
      revision.current += 1;
      pages.current += 1;
      setMessages(items => [...new Map([...result.messages, ...items].map(item => [item.id, item])).values()].sort((a, b) => a.id - b.id));
      setHasMore(result.hasMore);
    } catch (err) {
      if (active.current) setActionError(err.message);
    } finally {
      if (active.current) setLoadingOlder(false);
    }
  }

  return { messages, pending, status, loading, error, actionError, uploading, hasMore, loadingOlder,
    sendMessage, deleteMessage, uploadFile, downloadFile, loadOlder };
}
