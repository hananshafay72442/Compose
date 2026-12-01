import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { formatEventTime } from '../events/eventTime';
import styles from './Notifications.module.css';

function compactTime(value, timezone) {
    const date = new Date(value), minutes = Math.max(0, Math.floor((Date.now() - date) / 60000));
    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes}m ago`;
    if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`;
    return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', ...(timezone ? { timeZone: timezone } : {}) }).format(date);
}

export default function NotificationItem({ row, timezone, read, dismiss, onOpenLink }) {
    const surface = useRef(null), gesture = useRef(null), suppressClick = useRef(false), alive = useRef(true);
    const [removing, setRemoving] = useState(false);
    useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
    const title = row.chat?.name ?? row.title.replace(/^University deadline:\s*(?:Moellim|Moodle|Canvas)\s*[·:—-]\s*/i, '');
    async function remove() {
        if (removing) return;
        setRemoving(true);
        // Let the card slide and collapse before changing the inbox data.
        await new Promise(resolve => { setTimeout(resolve, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 220); });
        const ok = await dismiss(row);
        if (!ok && alive.current) { setRemoving(false); surface.current?.style.setProperty('--swipe-x', '0px'); }
    }
    function reset() {
        surface.current?.removeAttribute('data-dragging');
        surface.current?.style.setProperty('--swipe-x', '0px');
        gesture.current = null;
    }
    return <li className={styles.notificationItem} data-unread={!row.read} data-removing={removing}>
        <div className={styles.swipeAction} aria-hidden="true"><span>Dismiss</span><span>Dismiss</span></div>
        <div ref={surface} className={styles.notificationSurface} onPointerDown={event => {
            suppressClick.current = false;
            if (row.actionRequired || event.pointerType === 'mouse' || removing || event.target.closest('button')) return;
            gesture.current = { x: event.clientX, y: event.clientY, id: event.pointerId, dx: 0, locked: false };
            suppressClick.current = false;
        }} onPointerMove={event => {
            const g = gesture.current;
            if (!g || g.id !== event.pointerId) return;
            const dx = event.clientX - g.x, dy = event.clientY - g.y;
            if (!g.locked) {
                if (Math.max(Math.abs(dx), Math.abs(dy)) < 10) return;
                if (Math.abs(dy) >= Math.abs(dx)) { gesture.current = null; return; }
                g.locked = true; suppressClick.current = true;
                event.currentTarget.setPointerCapture(event.pointerId);
                event.currentTarget.dataset.dragging = 'true';
            }
            event.stopPropagation();
            g.dx = dx;
            event.currentTarget.style.setProperty('--swipe-x', `${dx * .9}px`);
        }} onPointerUp={event => {
            const g = gesture.current;
            if (!g || g.id !== event.pointerId) return;
            event.currentTarget.removeAttribute('data-dragging');
            if (g.locked) {
                event.stopPropagation();
                if (Math.abs(g.dx) >= Math.min(96, event.currentTarget.clientWidth * .3)) {
                    event.currentTarget.style.setProperty('--swipe-x', `${Math.sign(g.dx) * event.currentTarget.clientWidth}px`);
                    remove();
                } else reset();
            }
            gesture.current = null;
        }} onPointerCancel={reset} onClickCapture={event => {
            if (suppressClick.current) { event.preventDefault(); event.stopPropagation(); suppressClick.current = false; }
        }}>
            <Link className={styles.notificationLink} to={row.url} title={row.title} onClick={() => { read(row.id); onOpenLink?.(); }}>
                <span className={styles.notificationDot} aria-label={row.read ? undefined : 'Unread'} />
                <div className={styles.notificationCopy}>
                    <div className={styles.notificationTitle} data-chat={Boolean(row.chat)}><strong>{title}</strong>{row.count > 1 && <span className={styles.groupCount}>+{row.count - 1}</span>}</div>
                    {row.chat && <div className={styles.chatPreviews}>
                        {row.previews.map(({ messageId, sender, preview }) =>
                            <p key={messageId}><b>{sender}</b> {preview}</p>)}
                    </div>}
                    <div className={styles.notificationContext}><span title={`${row.label} · ${row.roomName}`}>{row.roomName || row.label}</span>{row.actionRequired ? <span>Action required</span> : <time dateTime={row.createdAt} title={formatEventTime(row.createdAt, timezone)}>{compactTime(row.createdAt, timezone)}</time>}</div>
                </div>
            </Link>
            {!row.actionRequired && <button type="button" className={styles.dismissButton} disabled={removing} aria-label={`Dismiss ${row.title}`} title="Dismiss notification" onClick={remove}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6" /></svg>
            </button>}
        </div>
    </li>;
}
