import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../../api';
import { useAccount } from '../account/AccountContext';
import { roomSocket } from '../rooms/roomSocket';
import { formatEventTime } from '../events/eventTime';
import styles from './Notifications.module.css';
const NotificationContext = createContext(null);

export function NotificationProvider({ children }) {
    const { user, settings } = useAccount();
    const [inbox, setInbox] = useState({ notifications: [], unread: 0, nextCursor: null });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [toast, setToast] = useState(null);
    const latest = useRef(0);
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
                const data = await api('/notifications', { signal: controller.signal });
                if (controller.signal.aborted || revision.current !== version) return;
                const newest = data.notifications[0];
                if (newest && newest.id > latest.current && Date.parse(newest.createdAt) >= started.current - 1000 && notify.current) setToast(newest);
                latest.current = Math.max(latest.current, newest?.id || 0);
                setInbox(data); setError('');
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
        timer = setInterval(() => { if (!document.hidden) refresh(); }, 30000);
        const socket = roomSocket();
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
    async function read(id) {
        writes.current += 1; revision.current += 1;
        setInbox(current => ({ ...current, unread: id ? Math.max(0, current.unread - (current.notifications.find(row => row.id === id)?.read ? 0 : 1)) : 0,
            notifications: current.notifications.map(row => !id || row.id === id ? { ...row, read: true } : row) }));
        try { await api('/notifications/read', { method: 'POST', body: id ? {id} : {all:true} }); }
        catch (err) { setError(err.message); }
        finally { writes.current -= 1; refresh(); }
    }
    async function more() {
        if (!inbox.nextCursor) return;
        try {
            const data = await api('/notifications?before=' + inbox.nextCursor);
            setInbox(current => ({ ...data, notifications: [...new Map([...current.notifications, ...data.notifications].map(row => [row.id,row])).values()] }));
        } catch (err) { setError(err.message); }
    }
    return <NotificationContext.Provider value={{...inbox, loading, error, refresh, read, more}}>
        {children}
        {toast && <aside className={styles.toast} role="status"><div><span>Event reminder</span><Link to={toast.url} onClick={() => { read(toast.id); setToast(null); }}>{toast.title}</Link><p>{formatEventTime(toast.startsAt, settings?.timezone)} · {toast.roomName}</p></div><button type="button" aria-label="Dismiss reminder" onClick={() => setToast(null)}>×</button></aside>}
    </NotificationContext.Provider>;
}
// eslint-disable-next-line react-refresh/only-export-components
export function useNotifications() { return useContext(NotificationContext); }
