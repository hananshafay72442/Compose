import { lazy, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import RoomConversations, { NewGroup, RoomPeople } from './RoomConversations';
import { MemberCount, RoomIcon, RoomMark } from './RoomIdentity';
import { RoomMessaging } from '../messaging';
import { roomRequest } from './workspaceApi';
import { roomSocket } from './roomSocket';
import RoomSettings from './RoomSettings';
import RoomDataError from './RoomDataError';
import LazyPanel from '../../components/LazyPanel';
import Modal from '../../components/Modal';
import NotificationBell from '../notifications/NotificationBell';
import styles from './RoomWorkspace.module.css';
import RoomSkeleton from "./RoomSkeleton";

const Announcement = lazy(() => import('../announcements/Announcement'));
const RoomDocuments = lazy(() => import('../collaboration/RoomDocuments'));
const ContributionPulse = lazy(() => import('../collaboration/ContributionPulse'));
const ResourceLibrary = lazy(() => import('../library/ResourceLibrary'));
const RoomSearch = lazy(() => import('../library/RoomSearch'));
const VisualBoard = lazy(() => import('../visual-board/VisualBoard'));
const RoomWhiteboard = lazy(() => import('../whiteboard/RoomWhiteboard'));
const DeadlinesPanel = lazy(() => import('../deadlines/DeadlinesPanel'));
const RoomVideos = lazy(() => import('../video-workbench/RoomVideos'));
const RoomTasks = lazy(() => import('../tasks/RoomTasks'));

const tools = [
    ['announcements', 'Announcements', 'announcement'],
    ['library', 'Resource Library', 'library'],
    ['documents', 'Documents', 'documents'],
    ['pulse', 'Contribution Pulse', 'pulse'],
    ['search', 'Search & Activity', 'search'],
    ['visual-board', 'Visual Board', 'pin'],
    ['board', 'Whiteboard', 'board'],
    ['videos', 'Video Workbench', 'video'],
    ['deadlines', 'Deadlines', 'deadlines'],
    ['tasks', 'Tasks', 'tasks'],
    ['calendar', 'Calendar', 'calendar'],
];

function BackToRooms() {
    return <Link to="/dashboard/rooms" className={styles.iconButton} aria-label="All rooms" title="All rooms">
        <RoomIcon name="back" />
    </Link>;
}

export default function RoomDetail() {
    const { token } = useParams();
    return <RoomWorkspace key={token} token={token} />;
}

function RoomWorkspace({ token }) {
    const [workspace, setWorkspace] = useState(null);
    const [compact, setCompact] = useState(() => window.matchMedia('(max-width: 800px)').matches);
    const [params] = useSearchParams();
    const navigate = useNavigate();
    const [dialog, setDialog] = useState(null);
    const workspaceRef = useRef(null);
    const content = useRef(null);
    const [pinRevision, setPinRevision] = useState(0);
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
        let activityTimer;
        socket.on('room:changed', event => {
            if (event.area === 'messaging') {
                if (!activityTimer) activityTimer = setTimeout(async () => {
                    await inFlight.current?.catch(() => {});
                    if (activityTimer && !document.hidden) refresh().catch(() => {});
                    activityTimer = null;
                }, 250);
                return;
            }
            if (event.area !== 'video') setPinRevision(previous => previous + 1);
            if (event.area !== 'video' && event.area !== 'visual-board') refresh().catch(() => {});
        });
        socket.connect();
        return () => { clearTimeout(activityTimer); activityTimer = null; socket.removeAllListeners(); socket.disconnect(); };
    }, [roomId, token, refresh]);

    const requested = params.get('view');
    const groups = workspace?.groups ?? [];
    const explicitGroup = groups.find(item => String(item.id) === params.get('group'));
    const defaultGroup = groups.find(item => item.name.toLowerCase() === 'general') ?? groups[0];
    const legacySchedule = requested === 'events' || requested === 'schedule';
    const legacyAnnouncement = (!requested || requested === 'overview') && params.has('announcement');
    const validTool = tools.some(([id]) => id === requested) && (requested !== 'board' || room?.settings.whiteboardEnabled);
    const defaultView = !compact && defaultGroup ? 'chat' : 'groups';
    const view = legacyAnnouncement ? 'announcements' : legacySchedule ? 'deadlines'
        : requested === 'chat' ? (explicitGroup ? 'chat' : 'groups')
        : requested === 'groups' || requested === 'settings' || validTool ? requested : defaultView;
    const group = explicitGroup ?? (view === 'chat' && requested !== 'chat' ? defaultGroup : undefined);

    useEffect(() => {
        const query = window.matchMedia('(max-width: 800px)');
        const update = () => setCompact(query.matches);
        query.addEventListener('change', update);
        return () => query.removeEventListener('change', update);
    }, []);

    // Canonicalize the initial/legacy route once the workspace is loaded.
    // Keep old announcement links working, and don't change explicit navigation.
    useEffect(() => {
        if (!workspace || (requested !== null && requested !== 'overview' && !legacyAnnouncement)) return;
        const next = new URLSearchParams(params);
        next.set('view', view);
        if (view === 'chat' && group) next.set('group', String(group.id));
        else next.delete('group');
        navigate({search: next.toString()}, {replace: true, preventScrollReset: true});
    }, [workspace, requested, legacyAnnouncement, params, view, group, navigate]);
    const admin = room?.role === 'owner' || room?.role === 'admin';
    const canCreate = room && !room.archived && (admin || room.settings.membersCanCreateGroups);
    const createDeadline = params.get('create') === '1';
    const availableTools = tools.filter(([id]) => id !== 'board' || room?.settings.whiteboardEnabled);
    const activeTool = availableTools.find(([id]) => id === view);

    useEffect(() => {
        const viewport = window.visualViewport;
        const element = workspaceRef.current;
        if (!viewport) return;
        function resize() {
            if (viewport.scale === 1) element.style.setProperty('--room-visible-height', `${viewport.height}px`);
            else element.style.removeProperty('--room-visible-height');
        }
        resize();
        viewport.addEventListener('resize', resize);
        return () => viewport.removeEventListener('resize', resize);
    }, []);

    useEffect(() => {
        if (content.current) content.current.scrollTop = 0;
    }, [view, group?.id]);

    function roomUrl(next, id, create = false) {
        const search = new URLSearchParams(params);
        for (const key of ['task', 'deadline', 'announcement', 'event', 'pin', 'message', 'recording', 'note', 'section', 'videoNote', 'scheduleType', 'resource', 'activity', 'document']) {
            search.delete(key);
        }
        search.set('view', next);
        if (id) search.set('group', id);
        else search.delete('group');
        if (create) search.set('create', '1');
        else search.delete('create');
        return { search: search.toString() };
    }

    function openView(next, id, create) {
        navigate(roomUrl(next, id, create), { preventScrollReset: true });
    }

    const refreshActivity = useCallback(async () => {
        const signal = lifetime.current?.signal;
        await inFlight.current?.catch(() => {});
        if (!signal?.aborted) refresh().catch(() => {});
    }, [refresh]);

    async function createGroup(name) {
        const created = await (await roomRequest(root + '/groups', { method: 'POST', body: { name } })).json();
        await inFlight.current?.catch(() => {});
        setWorkspace(current => current && !current.groups.some(item => item.id === created.id)
            ? { ...current, groups: [...current.groups, created] } : current);
        setDialog(null);
        openView('chat', created.id);
        refresh().catch(() => {});
    }

    return <section className={styles.workspace} ref={workspaceRef} data-view={view}>
        {error && <div className={styles.errorBanner}>
            {!workspace && <BackToRooms />}
            <RoomDataError error={error} retry={() => refresh().catch(() => {})} />
        </div>}
        {!workspace ? !error && <RoomSkeleton backLink={<BackToRooms />} /> : <div className={styles.shell}>
            <header className={styles.workspaceHeader}>
                <BackToRooms />
                <button type="button" className={styles.roomIdentity} aria-haspopup="dialog" onClick={() => setDialog('members')}>
                    <RoomMark name={room.roomName} icon="room" />
                    <span><strong>{room.roomName}</strong><small>{room.archived && 'Archived · '}<MemberCount count={workspace.members.length} /></small></span>
                </button>
                <div className={styles.roomControls}>
                    <Link to={roomUrl(view === 'settings' ? (compact || !defaultGroup ? 'groups' : 'chat') : 'settings', view === 'settings' ? (compact ? undefined : (group ?? defaultGroup)?.id) : group?.id)}
                        className={styles.iconButton} aria-label="Room settings" title="Room settings"
                        aria-current={view === 'settings' ? 'page' : undefined} preventScrollReset><RoomIcon name="settings" /></Link>
                    <NotificationBell />
                </div>
            </header>
            <RoomConversations groups={workspace.groups} count={workspace.members.length} userId={room.userId}
                selected={view === 'chat' ? group.id : null} groupUrl={id => roomUrl('chat', id)}
                onNew={canCreate ? () => setDialog('new') : undefined} />
            <div className={styles.roomMain}>
                <nav className={styles.roomTabs} aria-label="Room tools">
                    <Link to={roomUrl('groups')} className={styles.mobileGroups}
                        aria-current={view === 'groups' ? 'page' : undefined} preventScrollReset>
                        <RoomIcon name="chat" size={17} /> Conversations
                    </Link>
                    {availableTools.map(([id, name, icon]) =>
                        <Link key={id} data-room-tool={id} to={roomUrl(id)} aria-current={view === id ? 'page' : undefined} preventScrollReset>
                            <RoomIcon name={icon} size={17} />{name}
                        </Link>)}
                    <button type="button" className={styles.mobileTools} aria-haspopup="dialog"
                        aria-label="Room tools"
                        aria-current={activeTool ? 'page' : undefined} onClick={() => setDialog('tools')}>
                        <RoomIcon name={activeTool?.[2] ?? 'settings'} size={17} />
                        <span className={styles.toolName}>{activeTool?.[1] ?? 'Tools'}</span>
                        <span className={styles.shortToolName}>Tools</span>
                    </button>
                </nav>
                <div className={styles.content} ref={content}>
                    {room.archived && view !== 'chat' && <p className={styles.archiveNotice} role="status">This room is archived and read-only.</p>}
                    <LazyPanel resetKey={view}>
                        {view === 'announcements' ? <div className={styles.announcements}><Announcement key={roomId} roomId={room.id} readOnly={room.archived} /></div>
                            : view === 'settings' ? <RoomSettings room={room} group={group} members={workspace.members} onRefresh={refresh} />
                            : view === 'documents' ? <RoomDocuments key={roomId} room={room} revision={pinRevision} />
                            : view === 'pulse' ? <ContributionPulse key={roomId} room={room} members={workspace.members} />
                            : view === 'library' ? <ResourceLibrary key={roomId} room={room} revision={pinRevision} />
                            : view === 'search' ? <RoomSearch key={roomId} room={room} members={workspace.members} />
                            : view === 'visual-board' ? <VisualBoard room={room} members={workspace.members} revision={pinRevision} />
                            : view === 'board' ? <RoomWhiteboard room={room} />
                            : view === 'deadlines' ? <div className={styles.events}><DeadlinesPanel roomId={room.id} readOnly={room.archived} startCreating={createDeadline} /></div>
                            : view === 'tasks' || view === 'calendar' ? <RoomTasks key={view} room={room} members={workspace.members} calendar={view === 'calendar'} />
                            : view === 'videos' ? <RoomVideos room={room} currentUser={workspace.members.find(member => member.id === room.userId)} />
                            : view === 'chat' ? <RoomMessaging room={room} group={group} members={workspace.members}
                                backTo={roomUrl('groups')} onGroupInfo={() => setDialog('group')} onWorkspaceChange={refreshActivity} />
                            : <div className={styles.conversationEmpty}>
                                <RoomMark name="Conversations" icon="chat" />
                                <h2>Choose a conversation</h2><p>Open a group to catch up or share an update.</p>
                            </div>}
                    </LazyPanel>
                </div>
            </div>
            {dialog === 'tools' && <Modal title="Room tools" onClose={() => setDialog(null)}>
                <nav className={styles.toolPicker} aria-label="Choose a room tool">
                    {availableTools.map(([id, name, icon]) =>
                        <Link key={id} to={roomUrl(id)} aria-current={view === id ? 'page' : undefined}
                            preventScrollReset onClick={() => setDialog(null)}>
                            <RoomMark name={name} icon={icon} />{name}
                        </Link>)}
                </nav>
            </Modal>}
            {dialog === 'new' && <NewGroup onCreate={createGroup} onClose={() => setDialog(null)} />}
            {(dialog === 'members' || dialog === 'group') && <RoomPeople room={room}
                group={dialog === 'group' ? group : undefined} members={workspace.members}
                onClose={() => setDialog(null)} onManage={admin && (dialog !== 'group' || !room.archived) ? () => {
                    openView('settings', dialog === 'group' ? group?.id : undefined);
                    setDialog(null);
                } : undefined} />}
        </div>}
    </section>;
}
