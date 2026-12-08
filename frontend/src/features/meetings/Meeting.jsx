import { lazy, memo, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { api } from '../../api';
import LazyPanel from '../../components/LazyPanel';
import Modal from '../../components/Modal';
import ProfileAvatar from '../account/avatars/ProfileAvatar';
import { RoomIcon } from '../rooms/RoomIdentity';
import MeetingChat from './MeetingChat';
import { useMeeting } from './useMeeting';
import styles from './Meeting.module.css';

const MeetingBoard = lazy(() => import('./MeetingBoard'));
const RoomTasks = lazy(() => import('../tasks/RoomTasks'));
const VisualBoard = lazy(() => import('../visual-board/VisualBoard'));
const RoomWhiteboard = lazy(() => import('../whiteboard/RoomWhiteboard'));

const boards = [
    ['sketch', 'Meeting whiteboard', 'Clears when this meeting ends.', 'board'],
    ['saved', 'Room whiteboard', 'Edits are saved to this room.', 'board'],
];

const tools = [
    ['tasks', 'Tasks', 'Manage work for this room.', 'tasks'],
    ['visual', 'Visual Board', 'Open the room’s shared pins.', 'pin'],
];

const presentable = { sketch: 'Meeting whiteboard', saved: 'Room whiteboard', visual: 'Visual Board' };
const controls = [
    ['microphone', 'Unmute', 'Mute', 'Mic'],
    ['camera', 'Turn camera on', 'Turn camera off', 'Camera'],
    ['swap', 'Switch camera', 'Switching camera…', 'Switch'],
    ['hand', 'Raise hand', 'Lower hand', 'Hand'],
    ['sharing', 'Share screen', 'Stop screen sharing', 'Share'],
];

const controlPaths = {
    microphone: 'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 10v1a7 7 0 0 0 14 0v-1m-7 8v4m-3 0h6',
    camera: 'M3 6h12v12H3zM15 10l6-4v12l-6-4',
    swap: 'M7 7h2l1.4-2h3.2L15 7h2a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2zM15 12a3 3 0 0 0-5.1-2.1L8.5 11m0-2v2h2m-1.5 1a3 3 0 0 0 5.1 2.1l1.4-1.1m0 2v-2h-2',
    sharing: 'M3 4h18v13H3zM8 21h8m-4-4v4m0-13v5m-3-2 3-3 3 3',
    hand: 'M7 12V7a1.5 1.5 0 0 1 3 0v3-6a1.5 1.5 0 0 1 3 0v6-5a1.5 1.5 0 0 1 3 0v5-3a1.5 1.5 0 0 1 3 0v7a7 7 0 0 1-13 3l-2-4a1.5 1.5 0 0 1 3-1z',
};

function ControlIcon({ kind, off }) {
    return <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.7"
        strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={controlPaths[kind]} />{off && <path d="M3 3l18 18" />}
    </svg>;
}

function MeetingChoices({ title, choices, active, onChoose, onClose }) {
    return <Modal title={title} onClose={onClose} focusField={false}>
        <div className={styles.choices}>
            {choices.map(([value, name, description, icon, disabled]) => <button key={value} type="button"
                className={styles.choice} data-selected={active === value} disabled={disabled} onClick={() => onChoose(value)}>
                <span className={styles.choiceIcon}>{icon === 'sharing' ? <ControlIcon kind="sharing" /> : <RoomIcon name={icon} size={19} />}</span>
                <span className={styles.choiceContent}><strong>{name}</strong><small>{description}</small></span>
                {active === value && <span className={styles.choiceCurrent}>Open</span>}
            </button>)}
        </div>
    </Modal>;
}

const Stream = memo(function Stream({ stream, muted, visual, onPlaybackBlocked }) {
    const player = useRef(null);
    const [hasFrames, setHasFrames] = useState(false);
    useEffect(() => {
        const element = player.current;
        element.srcObject = stream ?? null;
        if (stream) element.play().catch(error => {
            if (error.name === 'NotAllowedError' && !muted && element.srcObject === stream)
                onPlaybackBlocked(element);
        });
        return () => { element.srcObject = null; };
    }, [stream, muted, onPlaybackBlocked]);
    return <video ref={player} autoPlay playsInline muted={muted} className={styles.video}
        data-visible={visual && hasFrames} onResize={event => setHasFrames(event.currentTarget.videoWidth > 0)} />;
});

export default function Meeting({ token, meetingId, room, members, revision, canEnd, backUrl, onRefresh }) {
    const meeting = useMeeting(token, meetingId);
    const [params] = useSearchParams();
    const [selectedTab, setTab] = useState('call');
    const [dismissedPresentation, setDismissedPresentation] = useState(null);
    const roomBoardEnabled = room.settings.whiteboardEnabled;
    const presentation = meeting.presentation?.view === 'saved' && !roomBoardEnabled ? null : meeting.presentation;
    const following = !!presentation && presentation.id !== dismissedPresentation;
    const activeTab = following ? presentation.view : selectedTab;
    const tab = activeTab === 'saved' && !roomBoardEnabled ? 'call' : activeTab;
    const presenting = !!presentation && presentation.presenter === meeting.self;
    const savedBoardId = Number(params.get('whiteboard')) || null;
    const boardActive = tab === 'sketch' || tab === 'saved';
    const toolsActive = tab === 'tasks' || tab === 'visual';
    const [boardOpened, setBoardOpened] = useState(false);
    if (tab === 'sketch' && !boardOpened) setBoardOpened(true);
    const [panel, setPanel] = useState(null);
    const [dialog, setDialog] = useState(null);
    const [busy, setBusy] = useState(false);
    const [presentationBusy, setPresentationBusy] = useState(false);
    const [presentationError, setPresentationError] = useState('');
    const [notice, setNotice] = useState('');
    const [copied, setCopied] = useState(false);
    const [link, setLink] = useState('');
    const [blocked, setBlocked] = useState(false);
    const blockedPlayers = useRef(new Set());
    const markPlaybackBlocked = useCallback(element => {
        blockedPlayers.current.add(element);
        setBlocked(true);
    }, []);
    const ready = meeting.connection === 'connected';
    const ended = meeting.connection === 'ended';
    const people = Object.values(meeting.people);
    const [latestRead, setLatestRead] = useState(null);
    const lastMessage = meeting.messages.at(-1)?.id;
    const unread = lastMessage && lastMessage !== latestRead && panel !== 'chat';
    const sorted = [...people].sort((a, b) => Number(b.sharing) - Number(a.sharing) || Number(a.id === meeting.self) - Number(b.id === meeting.self));

    useEffect(() => {
        if (!copied) return;
        const timer = setTimeout(() => setCopied(false), 2000);
        return () => clearTimeout(timer);
    }, [copied]);

    async function end() {
        setBusy(true);
        setNotice('');
        try {
            await api(`/room/${encodeURIComponent(token)}/meeting/${meetingId}`, { method: 'DELETE' });
            setDialog(null);
            onRefresh();
        } catch (failure) {
            setNotice(failure.message);
            if (failure.status === 404) onRefresh();
        } finally {
            setBusy(false);
        }
    }

    async function copyLink() {
        const url = new URL(window.location.href);
        url.search = new URLSearchParams({ view: 'meeting', meeting: meetingId }).toString();
        try {
            await navigator.clipboard.writeText(url.href);
            setCopied(true);
        } catch {
            setLink(url.href);
        }
    }

    function openView(view) {
        setDismissedPresentation(view === presentation?.view ? null : presentation?.id);
        setTab(view);
        setDialog(null);
    }

    async function presentBoard(view) {
        setPresentationError('');
        setPresentationBusy(true);
        try {
            await meeting.send('present', { view, boardId: view === 'saved' ? savedBoardId : null });
        } catch (failure) {
            setPresentationError(failure.message);
        } finally {
            setPresentationBusy(false);
        }
    }

    function togglePanel(name) {
        if (panel === 'chat') setLatestRead(lastMessage);
        setPanel(panel === name ? null : name);
    }

    function unmutePlayback() {
        const elements = [...blockedPlayers.current].filter(element => element.isConnected && element.srcObject);
        blockedPlayers.current.clear();
        setBlocked(false);
        elements.forEach(element => element.play().catch(error => {
            if (error.name === 'NotAllowedError' && element.isConnected) markPlaybackBlocked(element);
        }));
    }

    return <section className={styles.meeting} aria-label="Room meeting">
        <header className={styles.header}>
            <div className={styles.identity}>
                <span className={styles.meetingMark}><RoomIcon name="meeting" size={20} /></span>
                <div className={styles.heading}>
                    <h1>{room.roomName}</h1>
                    {!ready && !ended && <span className={styles.connection} role="status">
                        {meeting.connection === 'reconnecting' ? 'Reconnecting…' : 'Joining…'}
                    </span>}
                </div>
            </div>
            <div className={styles.headerActions}>
                {!ended && <button type="button" className={styles.copyButton} onClick={copyLink}
                    aria-label={copied ? 'Meeting link copied' : 'Copy meeting link'}>
                    <RoomIcon name="link" size={21} />
                    <span className={styles.copyLabel} role="status">{copied ? 'Link copied' : 'Copy link'}</span>
                </button>}
            </div>
        </header>
        {link && <div className={styles.copyFallback}>
            <label>Meeting link <input value={link} readOnly onFocus={event => event.target.select()} /></label>
            <button type="button" onClick={() => setLink('')}>Close</button>
        </div>}
        {meeting.error && <p className={styles.feedback} role="status">{meeting.error}</p>}
        {ended ? <div className={styles.ended}>
            <Link className={styles.primary} to={backUrl}>Return to room</Link>
            {meeting.canRetry && <button type="button" onClick={meeting.reconnect}>Try joining again</button>}
        </div> : <>
            <nav className={styles.tools} aria-label="Meeting view">
                <button type="button" aria-pressed={tab === 'call'} onClick={() => openView('call')}>
                    <RoomIcon name="meeting" size={18} /> <span>Call</span>
                </button>
                <button type="button" data-selected={boardActive} aria-haspopup={roomBoardEnabled ? 'dialog' : undefined}
                    aria-pressed={roomBoardEnabled ? undefined : boardActive}
                    disabled={!ready && !boardActive}
                    onClick={() => roomBoardEnabled ? setDialog('whiteboard') : openView('sketch')}>
                    <RoomIcon name="board" size={18} /> <span>Whiteboard</span>
                    {roomBoardEnabled && <RoomIcon name="down" size={13} />}
                </button>
                <button type="button" data-selected={toolsActive} aria-haspopup="dialog"
                    disabled={!ready && !toolsActive} onClick={() => setDialog('tools')}>
                    <RoomIcon name="tools" size={17} /> <span>Tools</span><RoomIcon name="down" size={13} />
                </button>
            </nav>
            {blocked && <div className={styles.playbackNotice}><button type="button" onClick={unmutePlayback}>Enable call audio</button></div>}
            {presentation ? <div className={styles.presentation}>
                <p role="status"><RoomIcon name="board" size={19} />
                    <span>{presenting ? 'You’re presenting' : presentation.name + ' is presenting'} · {presentable[presentation.view]}</span>
                </p>
                {!following && <button type="button" onClick={() => { setDismissedPresentation(null); setPanel(null); }}>Open board</button>}
                {presenting && <button type="button" disabled={!ready || presentationBusy} onClick={() => presentBoard(null)}>Stop presenting</button>}
            </div> : presentable[tab] && <div className={styles.presentation}>
                <button type="button" className={styles.presentButton}
                    disabled={!ready || presentationBusy || (tab === 'saved' && !savedBoardId)}
                    onClick={() => presentBoard(tab)}>
                    <ControlIcon kind="sharing" /> Present board
                </button>
            </div>}
            {presentationError && <p className={styles.feedback} role="alert">{presentationError}</p>}
            <div className={styles.body} data-panel={!!panel}>
                <div className={styles.stage}>
                    <div className={styles.tiles} data-hidden={tab !== 'call'} data-count={people.length} aria-hidden={tab !== 'call'} aria-label="Call participants">
                        {!people.length && <p className={styles.waiting} role="status">Connecting to the call…</p>}
                        {sorted.map(person => {
                            const mine = person.id === meeting.self;
                            const stream = mine ? meeting.preview : meeting.streams[person.id];
                            const state = meeting.peerStates[person.id];
                            const visible = Boolean(stream && (person.camera || person.sharing || mine && meeting.preview));
                            return <article className={styles.tile} key={person.id} data-sharing={person.sharing}>
                                <ProfileAvatar avatar={person.avatar} name={person.name} className={styles.avatar} />
                                {stream && <Stream stream={stream} muted={mine} visual={visible} onPlaybackBlocked={markPlaybackBlocked} />}
                                <div className={styles.tileLabel}>
                                    <span>{person.name}</span>{mine && <span className={styles.selfTag}>You</span>}
                                    {person.hand && <span title="Hand raised" aria-label="Hand raised"><ControlIcon kind="hand" /></span>}
                                    {!person.microphone && <span title="Muted" aria-label="Muted"><ControlIcon kind="microphone" off /></span>}
                                    {person.sharing && <span className={styles.tileStatus}>Sharing</span>}
                                    {(state === 'failed' || state === 'disconnected') &&
                                        <span className={styles.tileStatus}>{state === 'failed' ? 'Media unavailable' : 'Reconnecting media'}</span>}
                                </div>
                            </article>;
                        })}
                    </div>
                    {boardOpened && meeting.boardSocket && <div className={styles.toolContent} hidden={tab !== 'sketch'}>
                        <LazyPanel resetKey={meetingId}>
                            <MeetingBoard room={room} socket={meeting.boardSocket} active={tab === 'sketch'} autoFit={following && !presenting} />
                        </LazyPanel>
                    </div>}
                    {tab !== 'call' && tab !== 'sketch' && <div className={styles.toolContent}>
                        <LazyPanel resetKey={tab}>
                            {tab === 'saved' ? <RoomWhiteboard room={room} revision={revision} inMeeting
                                presentedBoardId={following ? presentation.boardId : null} autoFit={following && !presenting} /> :
                                    tab === 'tasks' ? <RoomTasks room={room} members={members} /> :
                                        <VisualBoard key={following && !presenting ? presentation.id : 'visual'}
                                            room={room} members={members} revision={revision} />}
                        </LazyPanel>
                    </div>}
                </div>
                <aside className={styles.sidePanel} hidden={!panel} aria-label={panel === 'chat' ? 'Meeting chat' : 'Participants'}>
                    <header>
                        <h2>{panel === 'chat' ? 'Meeting chat' : `Participants (${people.length})`}</h2>
                        <button className={styles.iconButton} type="button" onClick={() => togglePanel(panel)} aria-label="Close meeting sidebar">
                            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                                <path d="m6 6 12 12M18 6 6 18" />
                            </svg>
                        </button>
                    </header>
                    <div className={styles.panelContent} hidden={panel !== 'chat'}>
                        <MeetingChat messages={meeting.messages} userId={room.userId} ready={ready} send={meeting.send} open={panel === 'chat'} />
                    </div>
                    {panel === 'people' && <ul className={styles.people}>
                        {[...people].sort((a, b) => Number(b.hand) - Number(a.hand)).map(person =>
                            <li key={person.id}>
                                <ProfileAvatar avatar={person.avatar} name={person.name} />
                                <div><strong>{person.name}</strong>{person.id === meeting.self && <small>You</small>}</div>
                                {person.hand && <span className={styles.raised} title="Hand raised" aria-label="Hand raised">
                                    <ControlIcon kind="hand" />
                                </span>}
                                {!person.microphone && <span className={styles.muted} title="Muted" aria-label="Muted">
                                    <ControlIcon kind="microphone" off />
                                </span>}
                            </li>)}
                    </ul>}
                </aside>
            </div>
            <footer className={styles.footer} aria-label="Call controls">
                <div className={styles.mediaControls}>
                    {controls.map(([kind, off, on, label]) => {
                        if (kind === 'swap' && !meeting.canSwitchCamera) return null;
                        if (kind === 'sharing' && !navigator.mediaDevices?.getDisplayMedia) return null;
                        const swap = kind === 'swap';
                        const enabled = swap ? meeting.switchingCamera : meeting.status[kind];
                        const title = enabled ? on : off;
                        return <button key={kind} type="button" className={kind === 'sharing' ? styles.screenControl : undefined}
                            aria-pressed={swap ? undefined : enabled} aria-label={title} title={title}
                            disabled={(!ready && !enabled) || ((swap || kind === 'camera') && meeting.switchingCamera)}
                            onClick={swap ? meeting.switchCamera : () => meeting.toggle(kind)}>
                            <ControlIcon kind={kind} off={(kind === 'camera' || kind === 'microphone') && !enabled} />
                            <span className={styles.mediaLabel}>{label}</span>
                        </button>;
                    })}
                </div>
                <div className={styles.callActions}>
                    <button type="button" className={styles.panelButton} aria-label={unread ? 'Chat, unread messages' : 'Chat'}
                        aria-expanded={panel === 'chat'} onClick={() => togglePanel('chat')}>
                        <RoomIcon name="chat" size={23} /><span className={styles.actionLabel}>Chat</span>
                        {unread && <span className={styles.unread} aria-hidden="true" />}
                    </button>
                    <button type="button" className={styles.panelButton} aria-label={`People, ${people.length} in meeting`}
                        aria-expanded={panel === 'people'} onClick={() => togglePanel('people')}>
                        <RoomIcon name="people" size={23} /><span className={styles.actionLabel}>People <span>{people.length}</span></span>
                    </button>
                    <button type="button" className={styles.leave} aria-haspopup="dialog" aria-label="Leave call"
                        title="Leave call" onClick={() => { setNotice(''); setDialog('leave'); }}>
                        <RoomIcon name="hangup" size={24} /><span className={styles.actionLabel}>Leave</span>
                    </button>
                </div>
            </footer>
            {dialog === 'whiteboard' && <MeetingChoices title="Open a whiteboard" choices={roomBoardEnabled ? boards : boards.slice(0, 1)}
                active={tab} onChoose={openView} onClose={() => setDialog(null)} />}
            {dialog === 'tools' && <MeetingChoices title="Meeting tools" choices={navigator.mediaDevices?.getDisplayMedia
                ? [...tools, ['sharing', meeting.status.sharing ? 'Stop screen sharing' : 'Share screen',
                    'Share a screen, window, or tab with the call.', 'sharing', !ready && !meeting.status.sharing]]
                : tools} active={tab} onChoose={view => {
                    if (view === 'sharing') {
                        meeting.toggle('sharing');
                        setDialog(null);
                    } else openView(view);
                }} onClose={() => setDialog(null)} />}
            {dialog === 'leave' && <Modal title="Leave call?" onClose={() => setDialog(null)} busy={busy} focusField={false}>
                <div className={styles.choices}>
                    {busy ? <span className={styles.choice} aria-disabled="true">
                        <span className={styles.choiceContent}><strong>Leave meeting</strong></span>
                    </span> : <Link className={styles.choice} to={backUrl}>
                        <span className={styles.choiceIcon}><RoomIcon name="back" size={19} /></span>
                        <span className={styles.choiceContent}><strong>Leave meeting</strong><small>Return to the room. The call stays open.</small></span>
                    </Link>}
                    {canEnd && <button type="button" className={`${styles.choice} ${styles.dangerChoice}`}
                        onClick={end} disabled={busy}>
                        <span className={styles.choiceIcon}><RoomIcon name="hangup" size={20} /></span>
                        <span className={styles.choiceContent}><strong>{busy ? 'Ending…' : 'End for everyone'}</strong>
                            <small>Ends the call and clears its chat and meeting whiteboard.</small></span>
                    </button>}
                </div>
                {notice && <p role="alert" className={styles.feedback}>{notice}</p>}
                <div className={styles.dialogActions}>
                    <button type="button" className={styles.quiet} onClick={() => setDialog(null)} disabled={busy}>Cancel</button>
                </div>
            </Modal>}
        </>}
    </section>;
}
