import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { RoomMessaging } from '../messaging';
import { roomRequest } from './workspaceApi';
import { roomSocket } from './roomSocket';
import RoomSettings from './RoomSettings';
import RoomDataError from './RoomDataError';
import Skeleton from '../../components/Skeleton';
import NotificationBell from '../notifications/NotificationBell';
import styles from './RoomWorkspace.module.css';
import RoomOverview from "./RoomOverview";
import RoomDeadlines from "../deadlines/DeadlinesPanel";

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
    const [createEvent, setCreateEvent] = useState(false);
    const [error, setError] = useState(null);
    const [groupName, setGroupName] = useState('');
    const [creating, setCreating] = useState(false);
    const [createError, setCreateError] = useState('');
    const [copyStatus, setCopyStatus] = useState('');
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
        socket.on('connect', () => socket.emit('room:join', { token }, () => refresh().catch(() => {})));
        socket.on('room:changed', event => {
            if (event.area !== 'video') refresh().catch(() => {});
        });
        socket.connect();
        return () => { socket.removeAllListeners(); socket.disconnect(); };
    }, [roomId, token, refresh]);

    const group = workspace?.groups.find(item => item.id === selectedId) || workspace?.groups[0];
    const admin = room?.role === 'owner' || room?.role === 'admin';
    const activeArea = area || 'overview';
    const visibleArea = activeArea === 'board' && !room?.settings.whiteboardEnabled ? 'overview' : activeArea;
    const inviteUrl = window.location.origin + '/dashboard/rooms/join?token=' + token;

    async function createGroup(event) {
        event.preventDefault(); setCreating(true); setCreateError('');
        try {
            const created = await (await roomRequest(root + '/groups', { method: 'POST', body: { name: groupName } })).json();
            setGroupName(''); await refresh(); setSelectedId(created.id); setArea('chat');
        } catch (err) { setCreateError(err.message); }
        finally { setCreating(false); }
    }
    async function copyInvite() {
        try { await navigator.clipboard.writeText(inviteUrl); setCopyStatus('Invite link copied.'); }
        catch { setCopyStatus('Select and copy the invite link.'); }
    }

    return <section className={styles.workspace}>
        {!workspace && <Link to="/dashboard/rooms" className={styles.back}>← Rooms</Link>}
        {error && <RoomDataError error={error} retry={() => refresh().catch(() => {})} />}
        {!workspace ? !error && <Skeleton kind="workspace" /> : <div className={styles.shell}>
            <aside className={styles.groups} aria-label="Room navigation">
                <div className={styles.roomIdentity}>
                    <Link to="/dashboard/rooms" className={styles.back}>← Rooms</Link>
                    <h1>{room.roomName}</h1>
                    <p>{room.preset === 'project' ? 'Project' : 'University'} · {room.memberCount} members</p>
                    <div className={styles.roomControls}>
                        <button type="button" className={styles.outline} aria-label="Room settings"
                            aria-pressed={visibleArea === 'settings'}
                            onClick={() => setArea(visibleArea === 'settings' ? null : 'settings')}>Settings</button>
                        <NotificationBell />
                    </div>
                </div>
                <nav aria-label="Room tools">
                    <button type="button" className={visibleArea === 'overview' ? styles.selected : ''} aria-current={visibleArea === 'overview' ? 'page' : undefined} onClick={() => setArea('overview')}><span aria-hidden="true">⌂</span><span>Overview</span></button>
                    {room.settings.whiteboardEnabled && <button type="button" className={visibleArea === 'board' ? styles.selected : ''} aria-current={visibleArea === 'board' ? 'page' : undefined} onClick={() => setArea('board')}><span aria-hidden="true">✎</span><span>Insight Board</span></button>}
                    <button type="button" className={visibleArea === 'videos' ? styles.selected : ''} aria-current={visibleArea === 'videos' ? 'page' : undefined} onClick={() => setArea('videos')}><span aria-hidden="true">▷</span><span>Video workbench</span></button>
                    <button type="button" className={visibleArea === 'events' ? styles.selected : ''} aria-current={visibleArea === 'events' ? 'page' : undefined} onClick={() => { setCreateEvent(false); setArea('events'); }}><span aria-hidden="true">◷</span><span>Events</span></button>
                    <button type="button" className={visibleArea === 'deadlines' ? styles.selected : ''} aria-current={visibleArea === 'deadlines' ? 'page' : undefined} onClick={() => setArea('deadlines')}><span aria-hidden="true">☑</span><span>Deadlines</span></button>
                </nav>
                <div className={styles.groupHeading}><strong>Conversations</strong><span>{workspace.groups.length}</span></div>
                <nav aria-label="Choose a group">
                    {workspace.groups.map(item => <button key={item.id} type="button" className={item.id === group?.id && visibleArea === 'chat' ? styles.selected : ''} aria-current={item.id === group?.id && visibleArea === 'chat' ? 'page' : undefined} onClick={() => { setSelectedId(item.id); setArea('chat'); }}><span aria-hidden="true">#</span><span>{item.name}</span></button>)}
                </nav>
                <details className={styles.roomDetails}>
                    <summary>Room details & invite</summary>
                    <p>{room.description || 'Your team’s shared workspace.'}</p>
                    {(admin || room.settings.membersCanCreateGroups) && <form className={styles.newGroup} onSubmit={createGroup}>
                        <label htmlFor="new-group">New group</label><div><input id="new-group" placeholder="e.g. Design" required maxLength={60} value={groupName} disabled={creating} onChange={event => setGroupName(event.target.value)} /><button type="submit" aria-label="Create group" disabled={creating || !groupName.trim()}>+</button></div>
                        {createError && <p className={styles.error} role="alert">{createError}</p>}
                    </form>}
                    <div className={styles.invite}><span>Room token <b>{room.token}</b></span><button type="button" className={styles.outline} onClick={copyInvite}>Copy invite link</button>
                        {copyStatus && <><p role="status">{copyStatus}</p><input aria-label="Invite link" readOnly value={inviteUrl} onFocus={event => event.target.select()} /></>}
                        {!room.settings.allowJoining && <p>New members cannot join right now.</p>}
                    </div>
                </details>
            </aside>
            <div className={styles.content}>
                <Suspense fallback={<Skeleton kind="workspace" />}>
                    {visibleArea === 'overview' ? <RoomOverview key={roomId} room={room} onOpenEvents={(create = false) => { setCreateEvent(create); setArea('events'); }} onOpenDeadlines={() => setArea('deadlines')} />
                        : visibleArea === 'settings' ? <RoomSettings room={room} group={group} members={workspace.members} onRefresh={refresh} />
                        : visibleArea === 'board' ? <RoomWhiteboard room={room} />
                        : visibleArea === 'events' ? <div style={{padding: '24px'}}><RoomEvents key={createEvent ? 'new' : 'list'} roomToken={token} startCreating={createEvent} /></div>
                        : visibleArea === 'deadlines' ? <RoomDeadlines key={roomId} roomId={roomId} />
                        : visibleArea === 'videos' ? <RoomVideos room={room} currentUser={workspace.members.find(member => member.id === room.userId)} />
                        : group ? <RoomMessaging room={room} group={group} onWorkspaceChange={refresh} />
                        : <p className={styles.loading}>Create a group in room details to start a conversation.</p>}
                </Suspense>
            </div>
        </div>}
    </section>;
}
