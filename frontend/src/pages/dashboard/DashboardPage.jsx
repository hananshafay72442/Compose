import ThemeToggle from '../../components/ThemeToggle';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../../api';
import { SkeletonBar } from '../../components/Skeleton';
import { useAccount } from '../../features/account/AccountContext';
import { formatEventTime, timeZone } from '../../features/events/eventTime';
import styles from './DashboardPage.module.css';
import RoomIllustration from '../../components/RoomIllustration';
import RoomPicture from '../../features/rooms/avatars/RoomPicture';
import { deadlineTime } from '../../features/deadlines/deadlinePresentation';

function positionRipple(event) {
    const button = event.currentTarget;
    const rect = button.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, event.clientX - rect.left));
    const y = Math.max(0, Math.min(rect.height, event.clientY - rect.top));
    const radius = Math.hypot(Math.max(x, rect.width - x), Math.max(y, rect.height - y));
    button.style.setProperty('--ripple-x', `${x}px`);
    button.style.setProperty('--ripple-y', `${y}px`);
    button.style.setProperty('--ripple-size', `${radius * 2}px`);
}

function ActivitySummary({ item, kind, zone, decorative = false }) {
    const Title = decorative ? 'span' : 'h3';
    const when = kind === 'announcements' ? item.createdAt : item.dueAt;
    const timing = kind === 'deadlines' ? deadlineTime(when, zone || timeZone(), Date.parse(when)) : null;

    return <>
        <span className={styles.sourceLabel}>{kind === 'deadlines' && item.source === 'moellim' ? 'Moellim' : kind === 'deadlines' ? 'Room deadline' : 'Room update'}<span aria-hidden="true"> · </span>{item.roomName?.replace(/^Moellim · /, '')}</span>
        <div className={styles.itemHeading}>
            <Title className={styles.itemTitle} title={decorative ? undefined : item.title}>{item.title}</Title>
            {kind === 'deadlines' && item.overdue && <span className={styles.overdue}>Overdue</span>}
        </div>

        {kind === 'announcements' && <p className={styles.excerpt}>{item.announcement}</p>}
        <time className={styles.when} dateTime={when}>
            {timing ? <><b>{timing.time}</b><span>{timing.date}</span></> : formatEventTime(when, zone)}
        </time>
    </>;
}

function ActivitySection({ title, subtitle, kind, items = [], loading, empty, zone }) {
    const [selectedId, setSelectedId] = useState(null);
    const [dragOffset, setDragOffset] = useState(0);
    const [settleFrom, setSettleFrom] = useState(null);
    const selectedIndex = items.findIndex(item => item.id === selectedId);
    const index = selectedIndex < 0 ? 0 : selectedIndex;
    const item = items[index];
    const gestureArea = useRef(null);
    const viewport = useRef(null);
    const pointer = useRef(null);
    const suppressClick = useRef(false);
    const wheelGesture = useRef({ total: 0, lastAt: 0, direction: 0, locked: false });

    const browse = useCallback(direction => {
        if (items.length < 2) return;
        setSettleFrom(null);
        setSelectedId(currentId => {
            const currentIndex = items.findIndex(row => row.id === currentId);
            const start = currentIndex < 0 ? 0 : currentIndex;
            return items[(start + direction + items.length) % items.length].id;
        });
    }, [items]);

    useEffect(() => {
        const element = gestureArea.current;
        if (!element || loading || items.length < 2) return;
        function onWheel(event) {
            if (event.ctrlKey || pointer.current) return;
            const horizontal = event.deltaX || (event.shiftKey ? event.deltaY : 0);
            if (!horizontal || (!event.shiftKey && Math.abs(horizontal) <= Math.abs(event.deltaY))) return;
            // Keep horizontal trackpad gestures here without blocking vertical scrolling or pinch zoom.
            if (event.cancelable) event.preventDefault();
            const now = performance.now();
            const direction = Math.sign(horizontal);
            const gesture = wheelGesture.current;
            if (now - gesture.lastAt > 200 || direction !== gesture.direction) {
                gesture.total = 0;
                gesture.locked = false;
            }
            gesture.lastAt = now;
            gesture.direction = direction;
            const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? element.clientWidth || 240 : 1;
            gesture.total += horizontal * scale;
            if (!gesture.locked && Math.abs(gesture.total) >= 45) {
                gesture.locked = true;
                browse(direction);
            }
        }
        element.addEventListener('wheel', onWheel, { passive: false });
        return () => element.removeEventListener('wheel', onWheel);
    }, [browse, items.length, loading]);

    function startDrag(event) {
        if (pointer.current || event.isPrimary === false) return;
        suppressClick.current = false;
        if (items.length < 2 || event.button !== 0 ||
            event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.target.closest('button')) return;
        setSettleFrom(null);
        pointer.current = {
            id: event.pointerId, x: event.clientX, y: event.clientY, axis: null,
            width: viewport.current.clientWidth || 240, offset: 0,
        };
    }

    function moveDrag(event) {
        const gesture = pointer.current;
        if (!gesture || gesture.id !== event.pointerId) return;
        const offset = event.clientX - gesture.x;
        const x = Math.abs(offset);
        const y = Math.abs(event.clientY - gesture.y);
        if (!gesture.axis && Math.max(x, y) >= 8) {
            gesture.axis = x > y * 1.2 ? 'x' : 'y';
            if (gesture.axis === 'x') event.currentTarget.setPointerCapture?.(event.pointerId);
        }
        if (gesture.axis === 'x') {
            suppressClick.current = true;
            gesture.offset = Math.max(-gesture.width, Math.min(gesture.width, offset));
            setDragOffset(gesture.offset);
        }
    }

    function finishDrag(event) {
        const gesture = pointer.current;
        if (!gesture || gesture.id !== event.pointerId) return;
        pointer.current = null;
        const distance = gesture.offset;
        if (gesture.axis === 'x') {
            setDragOffset(0);
            if (Math.abs(distance) >= Math.min(48, gesture.width * 0.35)) {
                const direction = Math.sign(distance);
                browse(-direction);
                setSettleFrom(`calc(${-direction * 100}% + ${distance}px)`);
            } else {
                setSettleFrom(`${distance}px`);
            }
        }
        if (event.currentTarget.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    }

    function cancelDrag(event) {
        const gesture = pointer.current;
        if (!gesture || gesture.id !== event.pointerId) return;
        pointer.current = null;
        setDragOffset(0);
        if (gesture.axis === 'x') setSettleFrom(`${gesture.offset}px`);
    }

    function preventDragClick(event) {
        if (!suppressClick.current || event.detail === 0) return;
        suppressClick.current = false;
        event.preventDefault();
        event.stopPropagation();
    }

    const target = item && (item.composeUrl || (kind === 'deadlines' ? `/dashboard/rooms/${encodeURIComponent(item.roomToken)}?view=deadlines&deadline=${item.id}` : `/dashboard/rooms/${encodeURIComponent(item.roomToken)}`));
    const moving = items.length > 1 && (dragOffset !== 0 || settleFrom !== null);

    return <section className={styles.activitySection} data-kind={kind} aria-label={title}>
        <header className={styles.sectionHeading}>
            <div><h2><svg className={styles.sectionIcon} viewBox="0 0 24 24" aria-hidden="true">{kind === 'deadlines' ? <><rect x="4" y="5" width="16" height="16" rx="3" /><path d="M8 3v4m8-4v4M4 11h16m-11 5h6" /></> : <path d="M4 10v6h4l10 4V6L8 10H4Zm4 6 2 5h3l-2-4m10-7v6" />}</svg>{title}</h2><p>{subtitle}</p></div>
            {kind === 'deadlines' && <Link to="/dashboard/deadlines">View all</Link>}
        </header>
        {loading ? <div className={styles.loadingRow} role="status" aria-label={`Loading dashboard ${kind}`}>
            <SkeletonBar width="75%" height={15} />
            <SkeletonBar width="40%" height={11} />
            <SkeletonBar width="60%" height={11} />
        </div> : !item ? <p className={styles.empty}>{empty}</p> : <div
            onKeyDown={event => { if (['ArrowLeft', 'ArrowRight'].includes(event.key) && !event.target.closest('button')) { event.preventDefault(); browse(event.key === 'ArrowLeft' ? -1 : 1); } }}
            ref={gestureArea} className={`${styles.previewRow} ${items.length > 1 ? styles.swipeable : ''}`}
            onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={finishDrag}
            onPointerLeave={event => { if (event.pointerType === 'mouse' && pointer.current?.axis !== 'x') pointer.current = null; }}
            onPointerCancel={cancelDrag} onLostPointerCapture={event => { if (event.target === event.currentTarget) cancelDrag(event); }}
            onClickCapture={preventDragClick} onDragStart={event => { if (items.length > 1) event.preventDefault(); }}>
            {items.length > 1 && <button type="button" className={`${styles.browseButton} ${styles.rippleButton}`} onPointerEnter={positionRipple} onPointerDown={positionRipple} aria-label={`Previous ${title.toLowerCase()}`} onClick={() => browse(-1)}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 7-5 5 5 5" /></svg>
            </button>}
            <div ref={viewport} className={styles.previewContent}>
                <div className={styles.slideTrack}
                    data-settling={moving && settleFrom !== null ? '' : undefined}
                    style={{ '--drag-offset': moving ? `${dragOffset}px` : undefined, '--settle-from': settleFrom ?? undefined }}
                    onAnimationEnd={() => setSettleFrom(null)}>
                    {moving && <div className={`${styles.activityLink} ${styles.slideNeighbor} ${styles.slideLeft}`} aria-hidden="true">
                        <ActivitySummary item={items[(index - 1 + items.length) % items.length]} kind={kind} zone={zone} decorative />
                    </div>}
                    <div aria-live="polite" aria-atomic="true">
                        <Link className={styles.activityLink} to={target}><ActivitySummary item={item} kind={kind} zone={zone} /></Link>
                    </div>
                    {moving && <div className={`${styles.activityLink} ${styles.slideNeighbor} ${styles.slideRight}`} aria-hidden="true">
                        <ActivitySummary item={items[(index + 1) % items.length]} kind={kind} zone={zone} decorative />
                    </div>}
                </div>
            </div>
            {items.length > 1 && <button type="button" className={`${styles.browseButton} ${styles.rippleButton}`} onPointerEnter={positionRipple} onPointerDown={positionRipple} aria-label={`Next ${title.toLowerCase()}`} onClick={() => browse(1)}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m10 7 5 5-5 5" /></svg>
            </button>}
        </div>}
        {items.length > 1 && !loading && <div className={styles.previewFooter}><span className={styles.positionDots} aria-hidden="true">{items.map((row, i) => <i key={row.id} data-active={i === index} />)}</span><span className={styles.previewCount}>{index + 1} / {items.length}</span></div>}
    </section>;
}

export default function DashboardPage() {
    const { settings, user } = useAccount();
    const [data, setData] = useState(null);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(true);
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        let busy = false;
        async function load() {
            if (busy || controller.signal.aborted) return;
            busy = true;
            try {
                const result = await api('/dashboard/overview', { signal: controller.signal });
                if (!controller.signal.aborted) { setData(result); setError(''); }
            } catch (err) {
                if (!controller.signal.aborted) {
                    if (err.status === 401 || err.status === 403) setData(null);
                    setError(err.message || 'Could not load your dashboard.');
                }
            } finally {
                busy = false;
                if (!controller.signal.aborted) setLoading(false);
            }
        }
        load();
        const refresh = () => { if (!document.hidden) load(); };
        const timer = setInterval(refresh, 30000);
        document.addEventListener('visibilitychange', refresh);
        return () => { controller.abort(); clearInterval(timer); document.removeEventListener('visibilitychange', refresh); };
    }, [attempt]);

    const zone = settings?.timezone || timeZone();
    const firstName = user?.name?.trim().split(/\s+/)[0] || 'there';
    return <section className={styles.dashboard} aria-label="Dashboard">
        <header className={styles.welcome}>
            <div><span className={styles.eyebrow}>Your workspace</span><h1>Welcome back, {firstName}.</h1></div>
            <span className={styles.today}>{data?.asOf ? new Intl.DateTimeFormat('en', { weekday: 'long', month: 'short', day: 'numeric', timeZone: zone }).format(new Date(data.asOf)) : 'Your daily overview'}</span>
        </header>
        {error && <p className={styles.error} role="alert">{error} <button type="button" onClick={() => { setLoading(true); setAttempt(value => value + 1); }}>Retry</button></p>}
        <div className={styles.workspaceGrid}>
            <section className={styles.roomSpotlight} aria-label="Room actions">
                <div className={styles.spotlightCopy}><span className={styles.eyebrow}>Space for the whole project</span>
                    <h2>Good work starts<br />with a room.</h2><p>Bring your people, ideas and next steps together.</p>
                    <div className={styles.actions}>
                        <Link to="/dashboard/rooms/new" className={`${styles.newButton} ${styles.rippleButton}`} onPointerEnter={positionRipple} onPointerDown={positionRipple}><span className={styles.buttonLabel}>+ Create room</span></Link>
                        <Link to="/dashboard/rooms/join" className={`${styles.joinButton} ${styles.rippleButton}`} onPointerEnter={positionRipple} onPointerDown={positionRipple}><span className={styles.buttonLabel}>Join with code</span></Link>
                    </div>
                </div><RoomIllustration animated className={styles.roomArt} />
            </section>
            <section className={styles.roomsPanel} aria-label="Your rooms">
                <header className={styles.roomsHeading}><h2>Your rooms {data && <span>{data.roomCount}</span>}</h2><Link to="/dashboard/rooms">View all <span aria-hidden="true">→</span></Link></header>
                {loading && !data ? <div className={styles.loadingRow}><SkeletonBar width="80%" /><SkeletonBar width="60%" /></div> : !data ? <p className={styles.empty}>Room shortcuts are unavailable. Try reloading above.</p> : data.rooms?.length ? <div className={styles.roomLinks}>{data.rooms.map(room => <Link key={room.token} to={'/dashboard/rooms/' + room.token}>
                    <RoomPicture avatar={room.avatar} preset={room.preset} className={styles.roomPicture} /><span><strong>{room.name}</strong><small>{room.memberCount} {room.memberCount === 1 ? 'member' : 'members'}</small></span><span className={styles.roomArrow} aria-hidden="true">→</span>
                </Link>)}</div> : <div className={styles.noRooms}><p>Your team’s next space belongs here.</p><Link to="/dashboard/rooms/join">Join your first room <span aria-hidden="true">→</span></Link></div>}
            </section>
        </div>
        <div className={styles.sectionLabel}><h2>Keep in the loop</h2><span>Swipe or use the arrows to browse</span></div>
        {(data || loading) && <div className={styles.activityGrid}>
            <ActivitySection title="Announcements" subtitle="Latest room updates" kind="announcements"
                items={data?.announcements} loading={!data && loading} empty="No announcements yet." zone={settings?.timezone} />
            <ActivitySection title="Deadlines" subtitle="Open deadlines, nearest due first" kind="deadlines"
                items={data?.deadlines}
                loading={!data && loading} empty="No open deadlines." zone={settings?.timezone} />
        </div>}

        <ThemeToggle />
    </section>;
}

