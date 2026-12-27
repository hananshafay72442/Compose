import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { roomSocket } from '../../rooms/roomSocket';
import { chatKey, forgetHistory, recentHistory, rememberHistory, rememberImage } from '../chatCache';
import { isChatImage } from '../chatAttachments';
import { messagingApi } from '../services/messagingApi';

// Keep in-flight and failed sends when members switch tabs or groups. The key
// includes the signed-in user. Sent and failed messages stay in memory.
const outboxes = new Map();
function getOutbox(key) {
  if (!outboxes.has(key)) {
    let snapshot = [];
    const listeners = new Set();
    outboxes.set(key, {
      subscribe: listener => { listeners.add(listener); return () => listeners.delete(listener); },
      snapshot: () => snapshot,
      update: change => { snapshot = change(snapshot); listeners.forEach(listener => listener()); },
    });
  }
  return outboxes.get(key);
}

export function useRoomMessages(roomId, groupId, userId, onActivity, latestId) {
  const api = useMemo(() => messagingApi(roomId, groupId), [roomId, groupId]);
  const key = chatKey(userId, roomId, groupId);
  // RoomChat remounts when the account, room or group changes.
  const [cached] = useState(() => recentHistory(key, latestId));
  const [messages, setMessages] = useState(cached?.messages ?? []);
  const [pins, setPins] = useState(cached?.pins ?? []);
  const [syncedAt, setSyncedAt] = useState(cached?.syncedAt);
  const [pinning, setPinning] = useState(false);
  const outbox = useMemo(() => getOutbox(key), [key]);
  const pending = useSyncExternalStore(outbox.subscribe, outbox.snapshot, outbox.snapshot);
  const setPending = outbox.update;
  const [loading, setLoading] = useState(!cached);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionNotice, setActionNotice] = useState('');
  const [uploading, setUploading] = useState(false);
  const [hasMore, setHasMore] = useState(cached?.hasMore ?? false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const olderInFlight = useRef(false);
  const active = useRef(false);
  const revision = useRef(0);
  const pages = useRef(cached?.pages ?? 1);

  useEffect(() => {
    if (syncedAt) rememberHistory(key, { messages, pins, hasMore, syncedAt });
  }, [key, messages, pins, hasMore, syncedAt]);

  useEffect(() => {
    active.current = true;
    const controller = new AbortController();
    let stopped = false;
    let timer;
    let fetching = false;
    let refreshAgain = false;
    let subscribed = false;
    let joinedBefore = false;
    let lastSync = cached?.syncedAt ?? 0;
    function schedule(delay) {
      clearTimeout(timer);
      timer = setTimeout(refresh, Math.max(0, delay));
    }
    let invalidationTimer;
    const socket = roomSocket();
    async function refresh() {
      if (stopped) return;
      if (fetching) { refreshAgain = true; return; }
      clearTimeout(timer);
      fetching = true;
      const version = revision.current;
      const started = performance.now();
      try {
        // Re-fetch loaded pages so deletions and missed updates are reconciled too.
        let before;
        let rows = [];
        let previews = [];
        let more = false;
        for (let page = 0; page < pages.current; page += 1) {
          const result = await api.history(controller.signal, before);
          if (page === 0) previews = result.pins || [];
          rows = [...result.messages, ...rows];
          more = result.hasMore;
          if (!more || !result.messages.length) break;
          before = result.messages[0].id;
        }
        if (!stopped && version === revision.current) {
          lastSync = Date.now();
          setSyncedAt(lastSync);
          setMessages(rows);
          setPins(previews);
          const delivered = new Set(rows.map(message => message.clientId));
          setPending(items => items.filter(item => !delivered.has(item.clientId) && !(item.state === 'sent' && item.acknowledgedAt <= started)));
          setHasMore(more);
          setError('');
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        if ([401, 403, 404].includes(err.status)) {
          forgetHistory(key);
          setSyncedAt(undefined);
          setMessages([]);
          setPins([]);
        }
        setError(err.message);
      } finally {
        fetching = false;
        if (!stopped) {
          setLoading(false);
          const delay = refreshAgain ? 0 : subscribed ? 15000 : 3000;
          refreshAgain = false;
          schedule(delay);
        }
      }
    }
    socket.on('connect', () => {
      socket.timeout(5000).emit('msg:join', { roomId, groupId }, (err, result) => {
        if (stopped) return;
        subscribed = !err && result?.ok;
        // The first join usually coincides with the initial history request.
        // A reconnect, however, may have missed changes.
        if (joinedBefore || (!err && !result?.ok)) refresh();
        else if (!fetching && lastSync) schedule(lastSync + (subscribed ? 15000 : 3000) - Date.now());
        joinedBefore = true;
      });
    });
    function fallback() {
      if (stopped || !subscribed) return;
      subscribed = false;
      if (!fetching) schedule(3000);
    }
    socket.on('disconnect', fallback);
    socket.on('connect_error', fallback);
    socket.on('msg:seen', change => {
      if (change.roomId !== roomId || change.groupId !== groupId) return;
      const ids = new Set(change.messageIds);
      setMessages(items => items.map(item => item.senderId === userId && ids.has(item.id)
        ? { ...item, seen: true, seenVersion: (item.seenVersion ?? 0) + 1 } : item));
    });
    socket.on('msg:changed', change => {
      if (change.roomId !== roomId || change.groupId !== groupId) return;
      if (!invalidationTimer) invalidationTimer = setTimeout(() => { invalidationTimer = null; refresh(); }, 150);
    });
    socket.connect();
    if (cached?.refreshIn) schedule(Math.min(cached.refreshIn, 3000));
    else refresh();
    return () => {
      stopped = true;
      active.current = false;
      controller.abort();
      clearTimeout(timer);
      clearTimeout(invalidationTimer);
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, [api, roomId, groupId, userId, setPending, key, cached]);

  const markSeen = useCallback(async messageIds => {
    try {
      await api.markSeen(messageIds);
      if (!active.current) return;
      const ids = new Set(messageIds);
      setMessages(items => items.map(item => ids.has(item.id) ? { ...item, seenByMe: true } : item));
    } catch {
      // A later history sync retries visible messages. Never interrupt typing.
    }
  }, [api]);

  function addMessage(message) {
    revision.current += 1;
    setMessages(items => [...items.filter(item => item.id !== message.id), message].sort((a, b) => a.id - b.id));
  }

  async function sendMessage(body, clientId = crypto.randomUUID(), context) {
    context = context || outbox.snapshot().find(item => item.clientId === clientId)?.context || {};
    setPending(items => [...items.filter(item => item.clientId !== clientId), { clientId, body, context, state: 'sending' }]);
    try {
      const message = await api.send(body, clientId, context);
      onActivity?.();
      if (active.current) addMessage(message);
      setPending(items => items.map(item => item.clientId === clientId ? { ...item, state: 'sent', message, acknowledgedAt: performance.now() } : item));
    } catch (err) {
      setPending(items => items.map(item => item.clientId === clientId
        ? { ...item, state: 'failed', error: err.message } : item));
    }
  }

  async function pinMessage(id, pinned) {
    if (pinning) return;
    setActionError('');
    setPinning(true);
    try {
      const result = await api.pin(id, pinned);
      if (!active.current) return;
      revision.current += 1;
      setPins(result.pins);
    } catch (err) {
      if (active.current) setActionError(err.message);
    } finally {
      if (active.current) setPinning(false);
    }
  }

  async function deleteMessage(id, reason) {
    setActionError('');
    try {
      await api.remove(id, reason);
      onActivity?.();
      const deletedQuote = reply => ({ ...reply, deleted: true, body: null, attachmentName: null, sourceTitle: null });
      setPending(items => items.filter(item => item.message?.id !== id).map(item => {
        let updated = item;
        if (item.message?.replyTo?.id === id) updated = { ...updated, message: { ...item.message, replyTo: deletedQuote(item.message.replyTo) } };
        if (item.context?.replyTo?.id === id) updated = { ...updated, context: { ...item.context, replyTo: deletedQuote(item.context.replyTo) } };
        return updated;
      }));
      if (active.current) {
        revision.current += 1;
        setPins(items => items.filter(pin => pin.id !== id));
        setMessages(items => items.filter(item => item.id !== id).map(item => item.replyTo?.id === id
          ? { ...item, replyTo: { ...item.replyTo, deleted: true, body: null, attachmentName: null, sourceTitle: null } } : item));
      }
    } catch (err) {
      if (reason) throw err;
      if (active.current) setActionError(err.message);
    }
  }

  async function uploadFile(file, caption, context) {
    setUploading(true);
    setActionNotice('');
    try {
      const message = await api.upload(file, caption, context);
      if (message.status !== 'pending') onActivity?.();
      if (!active.current) return;
      if (message.status === 'pending') {
        setActionNotice('File submitted for review. You can check its status in Room settings → My submissions.');
      } else {
        if (isChatImage(message.attachment)) rememberImage(key, message.attachment.id, file);
        addMessage(message);
      }
    } finally {
      if (active.current) setUploading(false);
    }
  }

  async function reportMessage(id, reason) {
    await api.report(id, reason);
    if (active.current) setActionNotice('Report sent to the room admins.');
  }

  async function downloadFile(file) {
    setActionError('');
    try { await api.download(file); }
    catch (err) { if (active.current) setActionError(err.message); }
  }

  async function loadOlder() {
    if (olderInFlight.current || loadingOlder || !hasMore || loading || !messages.length) return;
    olderInFlight.current = true;
    setLoadingOlder(true);
    setActionError('');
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
      olderInFlight.current = false;
      if (active.current) setLoadingOlder(false);
    }
  }

  const visibleMessages = useMemo(() => [...new Map([...pending.filter(item => item.state === 'sent').map(item => item.message), ...messages]
    .map(message => [message.id, message])).values()].sort((a,b) => a.id-b.id), [pending, messages]);
  return { messages: visibleMessages, pending: pending.filter(item => item.state !== 'sent'), loading, error, actionError, actionNotice, uploading, hasMore, loadingOlder,
    pins, pinning, pinMessage, markSeen, clearActionError: () => setActionError(''),
    receiveMessage: addMessage, sendMessage, deleteMessage, reportMessage, uploadFile, downloadFile, loadOlder,
    replaceMessage(item) {
      revision.current += 1;
      if (item.body) setPins(items => items.map(pin => pin.id === item.id ? { ...pin, text: item.body.slice(0, 240) } : pin));
      setMessages(current => current.map(message => message.id === item.id ? { ...message, ...item } : message));
    } };
}

