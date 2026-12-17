import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { api } from '../../api';
import { useAccount } from '../account/AccountContext';
import { roomSocket } from '../rooms/roomSocket';
import { formatEventTime } from '../events/eventTime';
import styles from './Notifications.module.css';
import NotificationPermissionPrompt from './NotificationPermissionPrompt';
const NotificationContext = createContext(null);
const endpoints = ['/notifications', '/notifications/room-activity', '/moellim/notifications'];
const emptyPage = { notifications: [], unread: 0, nextCursor: null };
const emptyInbox = endpoints.map(() => emptyPage);
const numericId = id => Number(String(id).replace('moodle-', '')) || 0;
const order = (a, b) => Number(Boolean(b.actionRequired)) - Number(Boolean(a.actionRequired)) || b.createdAt.localeCompare(a.createdAt) || Math.abs(numericId(b.id)) - Math.abs(numericId(a.id));
const labels = {hour: 'Room reminder', personal: 'Your reminder', message: 'New message', mention: 'Mention', reply: 'Reply',
    announcement: 'New announcement', deadline_created: 'New deadline', meeting: 'Meeting',
    event_created: 'New event', event_reminder: 'Event reminder',
    moodle: 'University activity', approval: 'Review decision', assignment: 'Task assignment', due: 'Due soon', due15: 'Due in 15 minutes', due_now: 'Deadline reached', account: 'Account security'};

function isOpenConversation(url, location) {
    const [path, query] = url.split('?');
    if (path !== location.pathname) return false;
    const destination = new URLSearchParams(query);
    const current = new URLSearchParams(location.search);
    return destination.get('view') === 'chat' && current.get('view') === 'chat'
        && destination.has('group') && destination.get('group') === current.get('group');
}

export function NotificationProvider({ children }) {
    const { user, settings } = useAccount();
    const location = useLocation();
    const [inbox, setInbox] = useState(emptyInbox);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [toast, setToast] = useState(null);
    const latest = useRef(endpoints.map(() => 0));
    const writes = useRef(0), revision = useRef(0);
    const started = useRef(0);
    const refreshRef = useRef(null);
    const notify = useRef(true);
    useEffect(() => { notify.current = settings?.notificationsEnabled !== false; }, [settings]);
    useEffect(() => {
        const controller = new AbortController();
        if (!started.current) started.current = Date.now();
        let busy = false, again = false, timer;
        async function refresh() {
            if (controller.signal.aborted) return;
            if (busy || writes.current) { again = true; return; }
            busy = true;
            const version = revision.current;
            try {
                const results = await Promise.allSettled(endpoints.map(path => api(path, { signal: controller.signal })));
                if (controller.signal.aborted || revision.current !== version) return;
                const recent = [];
                results.forEach((result, index) => {
                    if (result.status !== 'fulfilled') return;
                    const page = result.value;
                    const newest = page.notifications.find(row => !row.actionRequired);
                    if (newest && !newest.read && Math.abs(numericId(newest.id)) > latest.current[index]
                        && Date.parse(newest.createdAt) >= started.current - 1000) recent.push(newest);
                    latest.current[index] = Math.max(latest.current[index], Math.abs(numericId(newest?.id || 0)));
                });
                if (recent.length && notify.current) setToast(recent.sort(order)[0]);
                setInbox(current => current.map((page, index) =>
                    results[index].status === 'fulfilled' ? results[index].value : page));
                setError(results.some(result => result.status === 'rejected')
                    ? 'Some notifications couldn’t load.' : '');
            } catch (err) { if (!controller.signal.aborted) setError(err.message); }
            finally {
                busy = false;
                if (!controller.signal.aborted) {
                    setLoading(false);
                    if (again && !writes.current) { again = false; refresh(); }
                }
            }
        }
        refreshRef.current = refresh;
        refresh();
        const socket = roomSocket();
        let lastPoll=Date.now();
        timer = setInterval(() => {
            // Background workers do not share the web socket process; keep a periodic reconciliation.
            if (!document.hidden && Date.now()-lastPoll >= (socket.connected ? 60000 : 30000)) { lastPoll=Date.now(); refresh(); }
        }, 15000);
        socket.on('connect', refresh);
        socket.on('notifications:changed', refresh);
        socket.on('events:changed', () => { window.dispatchEvent(new Event('compose:events-changed')); refresh(); });
        socket.connect();
        const visible = () => { if (!document.hidden) refresh(); };
        const pushed = event => { if (event.data?.type === 'compose-notification') refresh(); };
        document.addEventListener('visibilitychange', visible);
        navigator.serviceWorker?.addEventListener('message', pushed);
        return () => { controller.abort(); clearInterval(timer); socket.removeAllListeners(); socket.disconnect(); document.removeEventListener('visibilitychange', visible); navigator.serviceWorker?.removeEventListener('message', pushed); };
    }, [user.id]);
    useEffect(() => {
        if (!toast) return;
        const timeout = setTimeout(() => setToast(null), 10000);
        return () => clearTimeout(timeout);
    }, [toast]);
    const refresh = useCallback(() => refreshRef.current?.(), []);
    async function read(id, value = true) {
        writes.current += 1; revision.current += 1;
        try {
            const targets = id ? [endpoints[String(id).startsWith('moodle-') ? 2 : id < 0 ? 1 : 0]] : endpoints;
            await Promise.all(targets.map(path => api(path + '/read', { method: 'POST', body: id ? { id, read: value } : {all:true} })));
        }
        catch (err) { setError(err.message); }
        finally { writes.current -= 1; refresh(); }
    }
    async function dismiss(row) {
        let succeeded = false;
        writes.current += 1; revision.current += 1;
        try {
            await api('/notifications/dismiss', { method: 'POST', body: { id: row.id } });
            const ids = new Set(row.ids || [row.id]);
            setInbox(current => current.map(page => ({ ...page,
                notifications: page.notifications.filter(item => !ids.has(item.id)),
                unread: Math.max(0, page.unread - page.notifications.filter(item => ids.has(item.id) && !item.read).length),
            })));
            setToast(current => current && ids.has(current.id) ? null : current);
            setError(''); succeeded = true;
            return true;
        } catch (err) { setError(err.message); return false; }
        finally { writes.current -= 1; if (succeeded) refresh(); }
    }
    async function more() {
        try {
            const data = await Promise.all(inbox.map((page, index) => page.nextCursor
                ? api(endpoints[index] + '?before=' + page.nextCursor) : null));
            setInbox(current => current.map((page, index) => data[index] && page.nextCursor === inbox[index].nextCursor
                ? { ...data[index], notifications: [...new Map([...page.notifications, ...data[index].notifications].map(row => [row.id, row])).values()] }
                : page));
        } catch (err) { setError(err.message); }
    }
    const grouped = new Map();
    for (const row of inbox.flatMap(page => page.notifications).sort(order)) {
        const key = row.groupKey || row.id;
        const group = grouped.get(key);
        if (group) {
            group.count += 1;
            group.ids.push(row.id);
            group.read &&= row.read;
            if (row.chat && group.previews.length < 2) group.previews.push(row.chat);
        } else grouped.set(key, {
            ...row, count: 1, ids: [row.id], label: labels[row.kind],
            previews: row.chat ? [row.chat] : [],
        });
    }
    const notifications = [...grouped.values()];
    const unread = inbox.reduce((total, page) => total + page.unread, 0);
    const nextCursor = inbox.some(page => page.nextCursor);
    return <NotificationContext.Provider value={{notifications, unread, nextCursor, loading, error, refresh, read, dismiss, more}}>
        {children}
        <NotificationPermissionPrompt active={location.pathname === '/dashboard' && !toast} />
        {toast && !isOpenConversation(toast.url, location) && <aside className={styles.toast} role="status"><div><span>{labels[toast.kind]}</span><Link to={toast.url} onClick={() => { read(toast.id); setToast(null); }}>{toast.title}</Link><p>{toast.startsAt && `${formatEventTime(toast.startsAt, settings?.timezone)} · `}{toast.roomName}</p></div><button type="button" aria-label="Dismiss notification" onClick={() => setToast(null)}>×</button></aside>}
    </NotificationContext.Provider>;
}
// eslint-disable-next-line react-refresh/only-export-components
export function useNotifications() { return useContext(NotificationContext); }
