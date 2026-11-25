import { lazy, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { RoomMessaging } from '../messaging';
import { roomRequest } from './workspaceApi';
import { roomSocket } from './roomSocket';
import RoomSettings from './RoomSettings';
import RoomDataError from './RoomDataError';
import LazyPanel from '../../components/LazyPanel';
import NotificationBell from '../notifications/NotificationBell';
import styles from './RoomWorkspace.module.css';
import RoomOverview from "./RoomOverview";
import RoomSkeleton from "./RoomSkeleton";
import RoomDeadlines from "../deadlines/DeadlinesPanel";

const VisualBoard = lazy(() => import('../visual-board/VisualBoard'));
const RoomWhiteboard = lazy(() => import('../whiteboard/RoomWhiteboard'));
const RoomEvents = lazy(() => import('../events/EventsPanel'));
const RoomVideos = lazy(() => import('../video-workbench/RoomVideos'));

export default function RoomDetail() {
    const { token } = useParams();
    return <RoomWorkspace key={token} token={token} />;
}

function RoomWorkspace({ token }) {
    const [workspace, setWorkspace] = useState(null);
    const [selectedId, setSelectedId] = useState(null);
    const [area, setArea] = useState(null);
    const [pinRevision, setPinRevision] = useState(0);
    const [createEvent, setCreateEvent] = useState(false);
    const [groupSearch, setGroupSearch] = useState('');
    const [error, setError] = useState(null);
    const lifetime = useRef(null);
    const inFlight = useRef(null);
    const root = '/room/' + encodeURIComponent(token);

    const refresh = useCallback(() => {
        if (inFlight.current) return inFlight.current;
        const signal = lifetime.current?.signal;
        const promise = roomRequest(root + '/workspace', { signal }).then(response => response.json()).then(data => {
            if (!signal?.aborted) { setWorkspace(data); setError(null); }
            return data;
        }).catch(err => {
            if (!signal?.aborted) {
                if (err.status === 401 || err.status === 404) setWorkspace(null);
                setError(err);
            }
            throw err;
        }).finally(() => { if (inFlight.current === promise) inFlight.current = null; });
        inFlight.current = promise;
        return promise;
    }, [root]);

    useEffect(() => {
        const controller = new AbortController();
        lifetime.current = controller;
        let timer;
        async function poll() {
            try { if (!document.hidden) await refresh(); }
            catch { /* The room shows a recoverable error. */ }
            finally { if (!controller.signal.aborted) timer = setTimeout(poll, 15000); }
        }
        poll();
        const onVisible = () => { if (!document.hidden) refresh().catch(() => {}); };
        document.addEventListener('visibilitychange', onVisible);
        return () => { controller.abort(); inFlight.current = null; clearTimeout(timer); document.removeEventListener('visibilitychange', onVisible); };
    }, [refresh]);

    const room = workspace?.room;
    const roomId = room?.id;
    useEffect(() => {
        if (!roomId) return;
        const socket = roomSocket();
        socket.on('connect', () => socket.emit('room:join', { token }, () => {
            refresh().catch(() => {});
            setPinRevision(previous => previous + 1);
        }));
        socket.on('events:changed', () => setPinRevision(previous => previous + 1));
        socket.on('room:changed', event => {
            if (event.area !== 'video') setPinRevision(previous => previous + 1);
            if (event.area !== 'video' && event.area !== 'visual-board') refresh().catch(() => {});
        });
        socket.connect();
        return () => { socket.removeAllListeners(); socket.disconnect(); };
    }, [roomId, token, refresh]);

    const group = workspace?.groups.find(item => item.id === selectedId) || workspace?.groups[0];
    const activeArea = area || 'overview';
    const visibleArea = activeArea === 'board' && !room?.settings.whiteboardEnabled ? 'overview' : activeArea;
    const filteredGroups = workspace?.groups.filter(item => item.name.toLowerCase().includes(groupSearch.trim().toLowerCase())) || [];

    async function createGroup(name) {
        const created = await (await roomRequest(root + '/groups', { method: 'POST', body: { name } })).json();
        // A refresh failure must not turn a saved group into a failed creation.
        await refresh().catch(() => {});
        setWorkspace(current => current ? { ...current,
            groups: current.groups.some(item => item.id === created.id) ? current.groups : [...current.groups, created],
        } : current);
        setSelectedId(created.id);
        setGroupSearch('');
        setArea('chat');
    }

    const roomTools = room && <nav className={visibleArea === 'chat' ? styles.sidebarTools : styles.roomTabs} aria-label="Room tools">
        <button type="button" className={visibleArea === 'overview' ? styles.selected : ''} aria-current={visibleArea === 'overview' ? 'page' : undefined} onClick={() => setArea('overview')}><span aria-hidden="true">⌂</span><span>Overview</span></button>
        <button type="button" className={visibleArea === 'visual-board' ? styles.selected : ''}
            aria-current={visibleArea === 'visual-board' ? 'page' : undefined} onClick={() => setArea('visual-board')}>
            <span aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                    strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" focusable="false" style={{ verticalAlign: 'middle' }}>
                    <path d="M9 4h6v5l2.5 3v2h-11v-2L9 9V4Zm3 10v6" transform="rotate(42 12 12)" />
                </svg>
            </span>
            <span>Visual Board</span>
        </button>
        {room.settings.whiteboardEnabled && <button type="button" className={visibleArea === 'board' ? styles.selected : ''} aria-current={visibleArea === 'board' ? 'page' : undefined} onClick={() => setArea('board')}><span aria-hidden="true">✎</span><span>Whiteboard</span></button>}
        <button type="button" className={visibleArea === 'videos' ? styles.selected : ''} aria-current={visibleArea === 'videos' ? 'page' : undefined} onClick={() => setArea('videos')}><span aria-hidden="true">▷</span><span>Video workbench</span></button>
        <button type="button" className={visibleArea === 'events' ? styles.selected : ''} aria-current={visibleArea === 'events' ? 'page' : undefined} onClick={() => { setCreateEvent(false); setArea('events'); }}><span aria-hidden="true">◷</span><span>Events</span></button>
        <button type="button" className={visibleArea === 'deadlines' ? styles.selected : ''} aria-current={visibleArea === 'deadlines' ? 'page' : undefined} onClick={() => setArea('deadlines')}><span aria-hidden="true">☑</span><span>Deadlines</span></button>
    </nav>;

    return <section className={styles.workspace}>
        {!workspace && error && <Link to="/dashboard/rooms" className={styles.back}>← Rooms</Link>}
        {error && <RoomDataError error={error} retry={() => refresh().catch(() => {})} />}
        {!workspace ? !error && <RoomSkeleton backLink={<Link to="/dashboard/rooms" className={styles.back}>← Rooms</Link>} /> : <div className={styles.shell}>
            <aside className={styles.groups} aria-label="Room navigation">
                <div className={styles.sidebarTop}>
                    <Link to="/dashboard/rooms" className={styles.back}>← Rooms</Link>
                    <div className={styles.roomControls}>
                        <button type="button" className={styles.settingsButton} aria-label="Room settings" title="Room settings"
                            aria-pressed={visibleArea === 'settings'}
                            onClick={() => setArea(visibleArea === 'settings' ? null : 'settings')}>
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M4 17h16" /><circle cx="9" cy="7" r="3" fill="var(--surface-soft)" /><circle cx="15" cy="17" r="3" fill="var(--surface-soft)" /></svg>
                        </button>
                        <NotificationBell />
                    </div>
                </div>
                <div className={styles.groupHeading}><strong>Conversations</strong><span>{workspace.groups.length}</span></div>
                <input className={styles.groupSearch} type="search" aria-label="Search conversations" placeholder="Find a conversation…" value={groupSearch} onChange={event => setGroupSearch(event.target.value)} />
                <nav className={styles.conversationList} aria-label="Choose a group">
                    {filteredGroups.map(item => <button key={item.id} type="button" className={item.id === group?.id && visibleArea === 'chat' ? styles.selected : ''} aria-current={item.id === group?.id && visibleArea === 'chat' ? 'page' : undefined} onClick={() => { setSelectedId(item.id); setArea('chat'); }}><span aria-hidden="true">#</span><span>{item.name}</span></button>)}
                    {filteredGroups.length === 0 && <p className={styles.noGroups}>{groupSearch.trim() ? 'No matching conversations.' : 'Create a group from Overview.'}</p>}
                </nav>
                {visibleArea === 'chat' && roomTools}
            </aside>
            <div className={styles.roomMain}>
                {room.archived && <p className={styles.archiveNotice} role="status">This room is archived and read-only.</p>}
                {visibleArea !== 'chat' && roomTools}
                <div className={styles.content}>
                    <LazyPanel resetKey={visibleArea}>
                        {visibleArea === 'overview' ? <RoomOverview key={roomId} room={room} onOpenEvents={(create = false) => { setCreateEvent(create); setArea('events'); }} onOpenDeadlines={() => setArea('deadlines')} onCreateGroup={createGroup} />
                            : visibleArea === 'settings' ? <RoomSettings room={room} group={group} members={workspace.members} onRefresh={refresh} />
                            : visibleArea === 'visual-board' ? <VisualBoard room={room} members={workspace.members} revision={pinRevision} />
                            : visibleArea === 'board' ? <RoomWhiteboard room={room} />
                            : visibleArea === 'events' ? <div style={{padding: '24px'}}><RoomEvents key={createEvent ? 'new' : 'list'} roomToken={token} startCreating={createEvent} /></div>
                            : visibleArea === 'deadlines' ? <RoomDeadlines key={roomId} roomId={roomId} readOnly={room.archived} />
                            : visibleArea === 'videos' ? <RoomVideos room={room} currentUser={workspace.members.find(member => member.id === room.userId)} />
                            : group ? <RoomMessaging room={room} group={group} members={workspace.members} onWorkspaceChange={refresh} />
                            : <p className={styles.loading}>Create a group from Overview to start a conversation.</p>}
                    </LazyPanel>
                </div>
            </div>
        </div>}
    </section>;
}



