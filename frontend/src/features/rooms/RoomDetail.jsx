import RoomPicture from './avatars/RoomPicture';
import { lazy, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import RoomConversations, { MobileConversations, NewGroup, RoomInvite } from './RoomConversations';
import RoomInfoPanel from './RoomInfoPanel';
import { MemberCount, RoomIcon, RoomMark } from './RoomIdentity';
import { RoomMessaging } from '../messaging';
import { roomRequest } from './workspaceApi';
import { roomSocket } from './roomSocket';
import RoomSettings from './RoomSettings';
import RoomDataError from './RoomDataError';
import LazyPanel from '../../components/LazyPanel';
import SidebarIcon from '../../components/icons/SidebarIcon';
import NotificationBell from '../notifications/NotificationBell';
import { GlobalSearchButton } from '../search/GlobalSearch';
import styles from './RoomWorkspace.module.css';
import RoomSkeleton from "./RoomSkeleton";
import RoomViewLoading from "./RoomViewLoading";
import { MeetingLoading } from "../meetings/MeetingLoading";
import SidebarResizeHandle from './SidebarResizeHandle';
import MobileRoomOverview from './MobileRoomOverview';

const Announcement = lazy(() => import('../announcements/Announcement'));
const ContributionPulse = lazy(() => import('../collaboration/ContributionPulse'));
const ResourceLibrary = lazy(() => import('../library/ResourceLibrary'));
const VisualBoard = lazy(() => import('../visual-board/VisualBoard'));
const RoomWhiteboard = lazy(() => import('../whiteboard/RoomWhiteboard'));
const DeadlinesPanel = lazy(() => import('../deadlines/DeadlinesPanel'));
const RoomVideos = lazy(() => import('../video-workbench/RoomVideos'));
const GpaCalculator = lazy(() => import('../gpa/GpaCalculator'));
const RoomTasks = lazy(() => import('../tasks/RoomTasks'));
const Meeting = lazy(() => import('../meetings/Meeting'));
const MeetingEntry = lazy(() => import('../meetings/MeetingLobby'));

const tools = [
    ['pulse', 'Contributions', 'See participation and shared work across your room.'],
    ['visual-board', 'Visual Board', 'Connect ideas, notes, and references.'],
    ['board', 'Whiteboard', 'Sketch and work through ideas together.'],
    ['videos', 'Video Workbench', 'Review videos and leave timestamped notes.'],
    ['gpa', 'GPA calculator', 'Calculate semester GPA and cumulative GPA privately.'],
    ['tasks', 'Tasks', 'Assign work and track what’s done.'],
];

const navigation = [
    ['groups', 'Conversations', 'chat', 'Chats'],
    ['announcements', 'Announcements', 'announcement', 'Updates'],
    ['deadlines', 'Deadlines', 'deadlines'],
    ['library', 'Resource Library', 'library', 'Library'],
    ['meeting', 'Meet', 'meeting'],
    ['tools', 'Tools', 'tools'],
];

function RoomNavigation({ view, roomUrl, toolIsOpen, meetingLive, mobile = false, compact = false }) {
    return <nav className={mobile ? styles.mobileNav : styles.workspaceNav} aria-label="Room navigation"
        data-room-bottom-nav={mobile && view !== 'chat' ? '' : undefined}>
        {navigation.filter(([id]) => mobile || id !== 'groups').map(([id, title, icon, shortTitle]) => {
            const live = id === 'meeting' && meetingLive;
            const label = live ? 'Meet, meeting is live' : title;
            return <Link key={id} to={roomUrl(id)} aria-label={label} title={compact ? label : undefined} preventScrollReset
                data-meeting-live={live ? 'true' : undefined}
                aria-current={view === id ? 'page' : id === 'tools' && toolIsOpen ? 'location' : undefined}>
                <span className={styles.navIcon}><RoomIcon name={icon} size={18} /></span>
                <span>{mobile ? shortTitle ?? title : title}</span>
            </Link>;
        })}
    </nav>;
}

function RoomTools({ tools, roomUrl }) {
    return <section className={styles.toolsPage} aria-labelledby="room-tools-title">
        <h1 id="room-tools-title">Room tools</h1>
        <ul className={styles.toolGrid}>
            {tools.map(([id, title, description]) => <li key={id}>
                <Link to={roomUrl(id)} preventScrollReset>
                    <img className={styles.toolThumbnail} src={`/room-tools/${id}.svg`} alt="" width={480} height={270} decoding="async" />
                    <div className={styles.toolCardBody}>
                        <span className={styles.toolCardCopy}><strong>{title}</strong><small>{description}</small></span>
                    </div>
                </Link>
            </li>)}
        </ul>
    </section>;
}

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
    const [isMobile, setIsMobile] = useState(() => window.matchMedia('(max-width: 800px)').matches);
    const [params] = useSearchParams();
    const { state: locationState } = useLocation();
    const navigate = useNavigate();
    const [dialog, setDialog] = useState(null);
    const [sidebarPreference, setSidebarPreference] = useState(null);
    const [documentSidebarOpen, setDocumentSidebarOpen] = useState(false);
    const workspaceRef = useRef(null);
    const content = useRef(null);
    const latestChat = useRef(null);
    const [gpaUpdate, setGpaUpdate] = useState(null);
    const [pinRevision, setPinRevision] = useState(0);
    const [libraryRevision, setLibraryRevision] = useState(0);
    // Keep recent listings when switching panels. The room workspace owns their lifetime.
    const [libraryCache] = useState(() => ({ pages: new Map(), folders: [], scope: null }));
    const refreshLibrary = useCallback(() => setLibraryRevision(value => value + 1), []);
    const [error, setError] = useState(null);
    const [meetingError, setMeetingError] = useState('');
    const [startingMeeting, setStartingMeeting] = useState(false);
    const lifetime = useRef(null);
    const inFlight = useRef(null);
    const root = '/room/' + encodeURIComponent(token);

    useEffect(() => {
        const media = window.matchMedia('(max-width: 800px)');
        const updateViewport = event => setIsMobile(event.matches);
        media.addEventListener('change', updateViewport);
        return () => media.removeEventListener('change', updateViewport);
    }, []);

    const socketOnline = useRef(false);
    const refresh = useCallback(() => {
        if (inFlight.current) return inFlight.current;
        const signal = lifetime.current?.signal;
        const promise = roomRequest(root + '/workspace', { signal }).then(response => response.json()).then(data => {
            if (!signal?.aborted) { setWorkspace(data); setError(null); }
            return data;
        }).catch(err => {
            if (!signal?.aborted) {
                if ([401, 403, 404].includes(err.status)) setWorkspace(null);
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
            finally { if (!controller.signal.aborted) timer = setTimeout(poll, socketOnline.current ? 45000 : 15000); }
        }
        poll();
        const onVisible = () => { if (!document.hidden) refresh().catch(() => {}); };
        document.addEventListener('visibilitychange', onVisible);
        window.addEventListener('compose:connection-restored', onVisible);
        return () => { controller.abort(); inFlight.current = null; clearTimeout(timer); document.removeEventListener('visibilitychange', onVisible); window.removeEventListener('compose:connection-restored', onVisible); };
    }, [refresh]);

    const room = workspace?.room;
    const roomId = room?.id;
    useEffect(() => {
        if (!roomId) return;
        const socket = roomSocket();
        let reconnectTimer;
        let retriedSession = false;
        socket.on('disconnect', () => { socketOnline.current = false; });
        socket.on('connect_error', () => {
            socketOnline.current = false;
            // A concurrent request can refresh the session before the first socket is authorized.
            if (!socket.active && !retriedSession) {
                retriedSession = true;
                reconnectTimer = setTimeout(() => socket.connect(), 750);
            }
        });
        socket.on('connect', () => {
            retriedSession = false;
            socket.timeout(5000).emit('room:join', { token }, (error, result) => {
                socketOnline.current = !error && !!result?.ok;
                refresh().catch(() => {});
                if (socketOnline.current) setPinRevision(previous => previous + 1);
            });
        });
        socket.on('room:meeting', async event => {
            // Only the lobby renders the roster. Start/end updates still reach every view.
            if (event?.roster && !workspaceRef.current?.hasAttribute('data-meeting-lobby')) return;
            await inFlight.current?.catch(() => {});
            refresh().catch(() => {});
        });
        socket.on('gpa:updated', setGpaUpdate);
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
        return () => { socketOnline.current=false; clearTimeout(activityTimer); clearTimeout(reconnectTimer); activityTimer = null; socket.removeAllListeners(); socket.disconnect(); };
    }, [roomId, token, refresh]);

    const requested = params.get('view');
    useEffect(() => {
        if (params.get('view') === 'calendar') navigate('/dashboard/calendar', { replace: true });
    }, [params, navigate]);

    const legacyEntry = !requested || (requested === 'overview' && !isMobile);
    const legacyAnnouncement = legacyEntry && params.has('announcement');
    const defaultConversation = legacyEntry && !legacyAnnouncement && room?.preset === 'general';
    const group = workspace?.groups.find(item => String(item.id) === params.get('group'))
        || (defaultConversation ? workspace?.groups[0] : undefined);
    const legacySchedule = requested === 'events' || requested === 'schedule';
    const availableTools = tools.filter(([id]) =>
        (id !== 'board' || room?.settings.whiteboardEnabled) && (id !== 'gpa' || room?.preset === 'university'));
    const toolIsOpen = availableTools.some(([id]) => id === requested);
    const knownView = toolIsOpen || requested === 'settings' || (isMobile && requested === 'overview') || navigation.some(([id]) => id === requested);
    const view = legacyAnnouncement ? 'announcements' : legacySchedule ? 'deadlines'
        : requested === 'documents' ? 'library' : requested === 'chat' ? (group ? 'chat' : 'groups') : knownView ? requested : isMobile && legacyEntry && !legacyAnnouncement ? 'overview' : defaultConversation ? (group ? 'chat' : 'groups') : 'tools';

    useEffect(() => {
        if (!workspace || !legacyEntry) return;
        const next = new URLSearchParams(params);
        next.set('view', view);
        if (view === 'chat' && group) next.set('group', String(group.id));
        else next.delete('group');
        navigate({ search: next.toString() }, { replace: true, preventScrollReset: true });
    }, [workspace, legacyEntry, params, view, group, navigate]);

    const meetingId = view === 'meeting' && /^[0-9a-f]{32}$/.test(params.get('meeting') ?? '') ? params.get('meeting') : null;
    const inLobby = view === 'meeting' && !meetingId;
    const videoRecordingId = view === 'videos' ? params.get('recording') : null;
    const documentOpen = view === 'library' && /^[1-9]\d{0,9}$/.test(params.get('document') || '');
    const loadingView = requested === 'chat' && params.has('group') ? 'chat' : requested === 'board' ? 'board' : view;
    const viewLabel = [...navigation, ...availableTools].find(([id]) => id === view)?.[1]
        || (view === 'settings' ? 'Room settings' : '');
    const fromRoomOverview = isMobile && locationState?.fromRoomOverview;
    const fromChats = isMobile && params.get('from') === 'chats';
    const chatBackView = fromRoomOverview ? 'overview' : 'groups';
    const roomFocus = Boolean(workspace ? view === 'chat' || documentOpen || meetingId : loadingView === 'chat' || meetingId);
    const sidebarOpen = documentOpen ? documentSidebarOpen
        : sidebarPreference ?? (view === 'chat' || navigation.some(([id]) => id === view));
    const sidebarCompact = !isMobile && !documentOpen && !sidebarOpen;
    const activeChatId = view === 'chat' ? group.id : null;
    const chatStorageKey = room ? `compose.last-room-chat:${room.userId}:${room.id}` : null;
    const sidebarLabel = sidebarOpen ? (documentOpen ? 'Hide sidebar' : 'Collapse sidebar') : 'Expand sidebar';
    const admin = room?.role === 'owner' || room?.role === 'admin';
    const canCreate = room && !room.archived && (room.effectivePermissions?.create_groups ?? (admin || room.settings.membersCanCreateGroups));
    const createDeadline = params.get('create') === '1';
    const infoOpen = dialog === 'members' || dialog === 'settings' || (dialog === 'group' && view === 'chat' && Boolean(group));

    useEffect(() => {
        if (!chatStorageKey || activeChatId == null) return;
        const id = String(activeChatId);
        latestChat.current = { key: chatStorageKey, id };
        try { localStorage.setItem(chatStorageKey, id); } catch { /* Keep the last chat in memory for this room visit. */ }
    }, [chatStorageKey, activeChatId]);

    useEffect(() => {
        // Catch up on roster changes ignored while another room tool was open.
        if (inLobby) refresh().catch(() => {});
    }, [inLobby, refresh]);

    useEffect(() => {
        const viewport = window.visualViewport;
        const element = workspaceRef.current;
        if (!viewport || !element) return;
        function resize() {
            if (Math.abs(viewport.scale - 1) < .01) element.style.setProperty('--room-visible-height', `${viewport.height}px`);
            else element.style.removeProperty('--room-visible-height');
        }
        resize();
        viewport.addEventListener('resize', resize);
        return () => { viewport.removeEventListener('resize', resize); element.style.removeProperty('--room-visible-height'); };
    }, []);

    useEffect(() => {
        if (content.current) content.current.scrollTop = 0;
    }, [view, group?.id, videoRecordingId]);

    function roomUrl(next, id) {
        const search = new URLSearchParams(params);
        for (const key of ['task', 'deadline', 'announcement', 'event', 'pin', 'message', 'recording', 'note', 'section', 'videoNote', 'scheduleType', 'resource', 'codePreview', 'activity', 'document', 'whiteboard', 'library', 'newDocument', 'meeting']) {
            search.delete(key);
        }
        search.set('view', next);
        search.delete('group');
        if (id && next === 'chat') search.set('group', id);
        if (id && next === 'meeting') search.set('meeting', id);
        search.delete('create');
        return { search: search.toString() };
    }

    function openView(next, id) {
        navigate(roomUrl(next, id), { preventScrollReset: true });
    }

    function openLatestChat(fallback) {
        let id = latestChat.current?.key === chatStorageKey ? latestChat.current.id : null;
        try { id = localStorage.getItem(chatStorageKey) ?? id; } catch { /* Use the last chat from this room visit. */ }
        const remembered = workspace.groups.find(item => String(item.id) === id);
        const groupId = remembered?.id ?? fallback;
        if (groupId == null) setSidebarPreference(true);
        openView(groupId == null ? 'groups' : 'chat', groupId);
    }

    const refreshActivity = useCallback(async () => {
        const signal = lifetime.current?.signal;
        await inFlight.current?.catch(() => {});
        if (!signal?.aborted) refresh().catch(() => {});
    }, [refresh]);

    const exitMeeting = useCallback(() => {
        // Use the same entry route as opening the room from the dashboard.
        navigate({ search: '' }, { replace: true });
        refreshActivity();
    }, [navigate, refreshActivity]);

    async function createGroup(name) {
        const created = await (await roomRequest(root + '/groups', { method: 'POST', body: { name } })).json();
        await inFlight.current?.catch(() => {});
        setWorkspace(current => current && !current.groups.some(item => item.id === created.id)
            ? { ...current, groups: [...current.groups, created] } : current);
        setDialog(null);
        navigate(roomUrl('chat', created.id), {
            preventScrollReset: true,
            state: view === 'overview' ? { fromRoomOverview: true } : undefined,
        });
        refresh().catch(() => {});
    }

    async function startMeeting() {
        if (startingMeeting) return;
        setStartingMeeting(true);
        setMeetingError('');
        try {
            const response = await roomRequest(root + '/meeting', { method: 'POST', body: {} });
            const status = await response.json();
            await inFlight.current?.catch(() => {});
            setWorkspace(current => current && { ...current, meeting: status });
            if (status.active) openView('meeting', status.active.id);
        } catch (failure) {
            setMeetingError(failure.message);
        } finally {
            setStartingMeeting(false);
        }
    }

    if (error && !workspace) throw error;

    const onNew = canCreate ? () => setDialog('new') : undefined;
    const groupUrl = id => roomUrl('chat', id);
    const mobileConversations = isMobile && workspace && <MobileConversations groups={workspace.groups}
        userId={room.userId} groupUrl={groupUrl} onNew={onNew} fromOverview={view === 'overview'} />;

    return <section className={styles.workspace} ref={workspaceRef} data-view={workspace ? view : loadingView} data-sidebar-open={sidebarOpen} data-document-open={documentOpen}
        data-meeting-lobby={inLobby ? '' : undefined} data-mobile-room-focus={roomFocus ? '' : undefined}>
        {error && error.code !== 'network_error' && <div className={styles.errorBanner}>
            <RoomDataError error={error} retry={() => refresh().catch(() => {})} />
        </div>}
        {!workspace ? meetingId ? <MeetingLoading /> : <RoomSkeleton view={loadingView} backLink={<BackToRooms />} /> : meetingId ? <LazyPanel resetKey={meetingId} fallback={<MeetingLoading />}>
            <Meeting key={meetingId} token={token} meetingId={meetingId} room={room} members={workspace.members}
                revision={pinRevision} canEnd={workspace.meeting?.active?.id === meetingId && workspace.meeting.active.canEnd}
                onExit={exitMeeting} />
        </LazyPanel> : <div className={styles.shell} data-info-open={infoOpen}>
            <header className={styles.workspaceHeader}>
                <div className={styles.workspaceBack}><BackToRooms /></div>
                <Link to={view === 'overview' ? '/dashboard/rooms' : roomUrl('overview')}
                    className={`${styles.iconButton} ${styles.mobileBack}`} preventScrollReset
                    aria-label={view === 'overview' ? 'Back to rooms' : 'Back to room overview'}>
                    <RoomIcon name="back" />
                </Link>
                <button type="button" className={`${styles.iconButton} ${styles.desktopSidebarToggle}`}
                    aria-label={sidebarLabel} title={sidebarLabel} aria-controls="room-sidebar" aria-expanded={sidebarOpen}
                    onClick={() => documentOpen ? setDocumentSidebarOpen(open => !open) : setSidebarPreference(!sidebarOpen)}>
                    <SidebarIcon />
                </button>
                <button type="button" className={styles.roomIdentity} aria-haspopup="dialog" aria-controls="room-info-panel"
                    aria-expanded={infoOpen && dialog !== 'group'} aria-label={`Room info for ${room.roomName}`} onClick={() => setDialog('members')}>
                    <RoomPicture avatar={room.avatar} preset={room.preset} />
                    <span>
                        <strong>{room.roomName}</strong>
                        <small className={viewLabel ? styles.roomMemberCount : undefined}>{room.archived && 'Archived · '}<MemberCount count={workspace.members.length} /></small>
                        {viewLabel && <small className={styles.mobileViewLabel}>{viewLabel}</small>}
                    </span>
                </button>
                <div className={styles.roomControls}>
                    <GlobalSearchButton />
                    <button type="button" className={styles.inviteButton} aria-label="Invite to room"
                        aria-haspopup="dialog" title="Invite to room" onClick={() => setDialog('invite')}>
                        <RoomIcon name="invite" size={18} /><span>Invite</span>
                    </button>
                    <button type="button" onClick={() => isMobile ? setDialog('settings') : navigate(roomUrl('settings'), {preventScrollReset:true})}
                        className={styles.iconButton} aria-label="Room settings" title="Room settings"
                        aria-haspopup={isMobile ? 'dialog' : undefined} aria-controls={isMobile ? 'room-info-panel' : undefined} aria-expanded={isMobile ? dialog === 'settings' : undefined}><RoomIcon name="settings" /></button>
                    <NotificationBell />
                </div>
            </header>
            {!isMobile && <RoomConversations groups={workspace.groups} userId={room.userId}
                selected={activeChatId} groupUrl={groupUrl} compact={sidebarCompact}
                onOpenLatest={openLatestChat} onNew={onNew}>
                <RoomNavigation view={view} roomUrl={roomUrl} toolIsOpen={toolIsOpen} meetingLive={!!workspace.meeting?.active} compact={sidebarCompact} />
                <SidebarResizeHandle />
            </RoomConversations>}
            {isMobile && view === 'groups' && <aside className={styles.groups}>{mobileConversations}</aside>}
            <div className={styles.roomMain}>
                <div className={styles.content} ref={content}>
                    {room.archived && view !== 'chat' && <p className={styles.archiveNotice} role="status">This room is archived and read-only.</p>}
                    <LazyPanel resetKey={view} fallback={<RoomViewLoading view={view} />}>
                        {view === 'overview' && isMobile ? <MobileRoomOverview workspace={workspace} roomUrl={roomUrl}>
                            {mobileConversations}
                        </MobileRoomOverview>
                            : view === 'meeting' ? <MeetingEntry room={room} meeting={workspace.meeting} members={workspace.members}
                            meetingUrl={roomUrl(isMobile ? 'overview' : 'tools')}
                            backLabel={isMobile ? 'Back to room overview' : undefined} joinUrl={id => roomUrl('meeting', id)}
                            onStart={startMeeting} starting={startingMeeting} error={meetingError} />
                            : view === 'tools' ? <RoomTools tools={availableTools} roomUrl={roomUrl} />
                            : view === 'announcements' ? <div className={styles.announcements}><Announcement key={roomId} roomId={room.id} readOnly={room.archived} /></div>
                            : view === 'settings' ? <RoomSettings room={room} group={group} members={workspace.members} onRefresh={refresh} fullPage={!isMobile} />
                            : view === 'pulse' ? <ContributionPulse key={roomId} room={room} members={workspace.members} />
                            : view === 'library' ? <ResourceLibrary key={roomId} mobile={isMobile} room={room} groups={workspace.groups} revision={pinRevision}
                                listingRevision={libraryRevision} cache={libraryCache} refreshLibrary={refreshLibrary} />
                            : view === 'visual-board' ? <VisualBoard room={room} members={workspace.members} revision={pinRevision} />
                            : view === 'board' ? <RoomWhiteboard room={room} revision={pinRevision} />
                            : view === 'deadlines' ? <div className={styles.events}><DeadlinesPanel roomId={room.id} mobileRoom={isMobile} readOnly={room.archived} startCreating={createDeadline} /></div>
                            : view === 'gpa' ? <GpaCalculator key={room.userId} room={room} admin={admin} update={gpaUpdate} />
                            : view === 'tasks' ? <RoomTasks key={view} room={room} members={workspace.members} />
                            : view === 'videos' ? <RoomVideos room={room} groups={workspace.groups} currentUser={workspace.members.find(member => member.id === room.userId)} />
                            : view === 'chat' ? <RoomMessaging room={room} group={group} members={workspace.members} groups={workspace.groups}
                                backTo={fromChats ? '/dashboard/chats' : roomUrl(chatBackView)}
                                backLabel={fromRoomOverview && !fromChats ? 'Back to room overview' : undefined} onGroupInfo={() => setDialog('group')} groupInfoOpen={dialog === 'group'} onWorkspaceChange={refreshActivity} />
                            : <div className={styles.conversationEmpty}>
                                <RoomMark name="Conversations" icon="chat" />
                                <h2>Choose a conversation</h2><p>Open a group to catch up or share an update.</p>
                            </div>}
                    </LazyPanel>
                </div>
            </div>
            <RoomNavigation view={view} roomUrl={roomUrl} toolIsOpen={toolIsOpen} meetingLive={!!workspace.meeting?.active} mobile />
            {dialog === 'invite' && <RoomInvite room={room} onClose={() => setDialog(null)} />}
            {dialog === 'new' && <NewGroup onCreate={createGroup} onClose={() => setDialog(null)} />}
            {infoOpen && <RoomInfoPanel key={`${dialog}:${dialog === 'group' ? group?.id : room.id}`} room={room}
                group={dialog === 'group' ? group : undefined} members={workspace.members}
                initialTab={dialog === 'settings' ? 'settings' : 'info'} onRefresh={refresh}
                onClose={() => setDialog(null)} onRoomSettings={() => setDialog('settings')}
                onInvite={!room.archived && room.settings.allowJoining !== false ? () => setDialog('invite') : undefined} />}
        </div>}
    </section>;
}
