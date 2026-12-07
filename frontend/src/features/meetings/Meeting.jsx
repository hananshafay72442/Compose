import { lazy, memo, useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../../api';
import LazyPanel from '../../components/LazyPanel';
import { RoomIcon } from '../rooms/RoomIdentity';
import MeetingBoard from './MeetingBoard';
import { useMeeting } from './useMeeting';
import styles from './Meeting.module.css';

const RoomTasks = lazy(() => import('../tasks/RoomTasks'));
const VisualBoard = lazy(() => import('../visual-board/VisualBoard'));
const RoomWhiteboard = lazy(() => import('../whiteboard/RoomWhiteboard'));

const tabs = [
    ['call', 'Call', 'video'], ['sketch', 'Meeting whiteboard', 'board'], ['saved', 'Room whiteboard', 'board'],
    ['tasks', 'Tasks', 'tasks'], ['visual', 'Visual Board', 'pin'],
];

const controls = [
    ['microphone', 'Unmute', 'Mute'],
    ['camera', 'Turn camera on', 'Turn camera off'],
    ['sharing', 'Share screen', 'Stop sharing'],
    ['hand', 'Raise hand', 'Lower hand'],
];

const controlPaths = {
    microphone: 'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 10v1a7 7 0 0 0 14 0v-1m-7 8v4m-3 0h6',
    camera: 'M3 6h12v12H3zM15 10l6-4v12l-6-4',
    sharing: 'M3 4h18v13H3zM8 21h8m-4-4v4m0-13v5m-3-2 3-3 3 3',
    hand: 'M7 12V7a1.5 1.5 0 0 1 3 0v3-6a1.5 1.5 0 0 1 3 0v6-5a1.5 1.5 0 0 1 3 0v5-3a1.5 1.5 0 0 1 3 0v7a7 7 0 0 1-13 3l-2-4a1.5 1.5 0 0 1 3-1z',
};

function ControlIcon({ kind, off }) {
    return <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.6"
        strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={controlPaths[kind]} />{off && <path d="M3 3l18 18" />}
    </svg>;
}

export function MeetingEntry({ room, meeting, meetingUrl, joinUrl, onStart, starting, error }) {
    return <section className={styles.entry} aria-labelledby="meeting-title">
        <div className={styles.entryIcon}><RoomIcon name="video" size={31} /></div>
        <h1 id="meeting-title">{room.roomName} meeting</h1>
        <p>{meeting?.active ? 'A meeting is in progress. Join with your camera and microphone off.' :
            meeting?.canStart ? 'Start a call with room members. Your camera and microphone are off when you join.' :
                'Room members can join as soon as an admin starts a meeting.'}</p>
        {error && <p className={styles.feedback} role="alert">{error}</p>}
        {meeting?.active ? <Link className={styles.primary} to={joinUrl(meeting.active.id)}>Join meeting</Link> :
            meeting?.canStart && <button className={styles.primary} type="button" disabled={starting} onClick={onStart}>
                {starting ? 'Starting…' : 'Start meeting'}
            </button>}
        <Link className={styles.textLink} to={meetingUrl}>Back to room tools</Link>
    </section>;
}

const Stream = memo(function Stream({ stream, muted, visual, onPlaybackBlocked }) {
    const player = useRef(null);
    useEffect(() => {
        const element = player.current;
        element.srcObject = stream ?? null;
        if (stream) element.play().catch(error => {
            if (error.name === 'NotAllowedError' && !muted && element.srcObject === stream)
                onPlaybackBlocked(element);
        });
        return () => { element.srcObject = null; };
    }, [stream, muted, onPlaybackBlocked]);
    return <video ref={player} autoPlay playsInline muted={muted} className={visual ? styles.video : styles.audioOnly} />;
});

function initial(name) {
    return Array.from(name.trim())[0]?.toUpperCase() ?? '?';
}

function Chat({ messages, ready, send }) {
    const [draft, setDraft] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const log = useRef(null);
    const stick = useRef(true);
    useEffect(() => {
        if (stick.current) log.current.scrollTop = log.current.scrollHeight;
    }, [messages]);

    async function submit(event) {
        event.preventDefault();
        if (!draft.trim() || busy || !ready) return;
        setBusy(true);
        setError('');
        try {
            await send('chat', { body: draft });
            stick.current = true;
            log.current?.scrollTo(0, log.current.scrollHeight);
            setDraft('');
        } catch (failure) {
            setError(failure.message);
        } finally {
            setBusy(false);
        }
    }

    return <div className={styles.chat}>
        <div className={styles.messages} ref={log} role="log" aria-label="Meeting messages" onScroll={event => {
            const node = event.currentTarget;
            stick.current = node.scrollHeight - node.scrollTop - node.clientHeight < 48;
        }}>
            {!messages.length && <p className={styles.muted}>Messages sent here clear when the meeting ends.</p>}
            {messages.map(message => <article key={message.id} className={styles.message}>
                <header><strong>{message.name}</strong> <time dateTime={message.time}>
                    {new Date(message.time).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</time></header>
                <p>{message.body}</p>
            </article>)}
        </div>
        {!!error && <p className={styles.feedback} role="alert">{error}</p>}
        <form onSubmit={submit} className={styles.chatForm}>
            <input aria-label="Meeting message" placeholder="Message everyone" maxLength={1000} value={draft}
                readOnly={busy} onChange={event => setDraft(event.target.value)} />
            <button type="submit" disabled={!ready || !draft.trim() || busy}>Send</button>
        </form>
    </div>;
}

export default function Meeting({ token, meetingId, room, members, revision, canEnd, backUrl, onRefresh }) {
    const meeting = useMeeting(token, meetingId);
    const [tab, setTab] = useState('call');
    const [panel, setPanel] = useState(null);
    const [endConfirm, setEndConfirm] = useState(false);
    const [busy, setBusy] = useState(false);
    const [notice, setNotice] = useState('');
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

    async function end() {
        setBusy(true);
        setNotice('');
        try {
            await api(`/room/${encodeURIComponent(token)}/meeting/${meetingId}`, { method: 'DELETE' });
            setEndConfirm(false);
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
            setNotice('Meeting link copied.');
        } catch {
            setLink(url.href);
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
            <div className={styles.heading}>
                <h1>{room.roomName}</h1>
                <span className={styles.connection} data-live={ready} role="status">
                    {ready ? 'Live meeting' : ended ? 'Outside meeting' : meeting.connection === 'reconnecting' ? 'Reconnecting…' : 'Joining…'}
                </span>
            </div>
            <div className={styles.headerActions}>
                {!ended && <button type="button" onClick={copyLink}><RoomIcon name="link" size={18} /> Copy link</button>}
                <Link to={backUrl} className={styles.quiet}><RoomIcon name="back" size={18} /> Room</Link>
            </div>
        </header>
        {link && <div className={styles.copyFallback}>
            <label>Meeting link <input value={link} readOnly onFocus={event => event.target.select()} /></label>
            <button type="button" onClick={() => setLink('')}>Close</button>
        </div>}
        {notice && <p className={styles.feedback} role="status">{notice}</p>}
        {meeting.error && <p className={styles.feedback} role="status">{meeting.error}</p>}
        {ended ? <div className={styles.ended}>
            <Link className={styles.primary} to={backUrl}>Return to room</Link>
            {meeting.canRetry && <button type="button" onClick={meeting.reconnect}>Try joining again</button>}
        </div> : <>
            <nav className={styles.tools} aria-label="Meeting view">
                {tabs.map(([id, label, icon]) => <button key={id} type="button" aria-pressed={tab === id}
                    disabled={!ready && id !== 'call'} onClick={() => setTab(id)}>
                    <RoomIcon name={icon} size={17} /> {label}
                </button>)}
            </nav>
            {blocked && <div className={styles.playbackNotice}><button type="button" onClick={unmutePlayback}>Enable call audio</button></div>}
            <div className={styles.body} data-panel={!!panel}>
                <div className={styles.stage}>
                    <div className={styles.tiles} data-hidden={tab !== 'call'} aria-label="Call participants">
                        {!people.length && <p className={styles.waiting} role="status">Connecting to the call…</p>}
                        {sorted.map(person => {
                            const mine = person.id === meeting.self;
                            const stream = mine ? meeting.preview : meeting.streams[person.id];
                            const state = meeting.peerStates[person.id];
                            const visible = Boolean(stream && (person.camera || person.sharing || mine && meeting.preview));
                            return <article className={styles.tile} key={person.id} data-sharing={person.sharing}>
                                {stream && <Stream stream={stream} muted={mine} visual={visible} onPlaybackBlocked={markPlaybackBlocked} />}
                                {!visible && <span className={styles.avatar} aria-hidden="true">{initial(person.name)}</span>}
                                <div className={styles.tileLabel}>
                                    <span>{person.name}{mine && ' (you)'}</span>
                                    {person.hand && <span title="Hand raised" aria-label="Hand raised"><ControlIcon kind="hand" /></span>}
                                    {!person.microphone && <span title="Muted" aria-label="Muted"><ControlIcon kind="microphone" off /></span>}
                                    {person.sharing && <span className={styles.tileStatus}>Sharing</span>}
                                    {(state === 'failed' || state === 'disconnected') &&
                                        <span className={styles.tileStatus}>{state === 'failed' ? 'Media unavailable' : 'Reconnecting media'}</span>}
                                </div>
                            </article>;
                        })}
                    </div>
                    {tab !== 'call' && <div className={styles.toolContent}>
                        <LazyPanel resetKey={tab}>
                            {tab === 'sketch' ? <MeetingBoard strokes={meeting.strokes} send={meeting.send} ready={ready} /> :
                                tab === 'saved' ? (room.settings.whiteboardEnabled ?
                                    <RoomWhiteboard room={room} revision={revision} /> :
                                    <p className={styles.toolNotice}>The room whiteboard is disabled in Room settings.</p>) :
                                    tab === 'tasks' ? <RoomTasks room={room} members={members} /> :
                                        <VisualBoard room={room} members={members} revision={revision} />}
                        </LazyPanel>
                    </div>}
                </div>
                <aside className={styles.sidePanel} hidden={!panel} aria-label={panel === 'chat' ? 'Meeting chat' : 'Participants'}>
                    <header>
                        <h2>{panel === 'chat' ? 'Meeting chat' : `Participants (${people.length})`}</h2>
                        <button type="button" onClick={() => togglePanel(panel)} aria-label="Close meeting sidebar">Close</button>
                    </header>
                    <div className={styles.panelContent} hidden={panel !== 'chat'}>
                        <Chat messages={meeting.messages} ready={ready} send={meeting.send} />
                    </div>
                    {panel === 'people' && <ul className={styles.people}>
                        {[...people].sort((a, b) => Number(b.hand) - Number(a.hand)).map(person =>
                            <li key={person.id}><span>{person.name}{person.id === meeting.self && ' (you)'}</span>
                                {person.hand && <span className={styles.raised}>Hand raised</span>}</li>)}
                    </ul>}
                </aside>
            </div>
            <footer className={styles.footer} aria-label="Call controls">
                <div className={styles.mediaControls}>
                    {controls.map(([kind, off, on]) => <button key={kind} type="button" aria-pressed={meeting.status[kind]}
                        disabled={(!ready && !meeting.status[kind]) || (kind === 'sharing' && !navigator.mediaDevices?.getDisplayMedia)}
                        onClick={() => meeting.toggle(kind)}
                        title={kind === 'sharing' && !navigator.mediaDevices?.getDisplayMedia
                            ? 'Screen sharing is unavailable on this device' : meeting.status[kind] ? on : off}>
                        <ControlIcon kind={kind} off={(kind === 'camera' || kind === 'microphone') && !meeting.status[kind]} />
                        <span>{meeting.status[kind] ? on : off}</span>
                    </button>)}
                </div>
                <div className={styles.callActions}>
                    <button type="button" aria-expanded={panel === 'chat'} onClick={() => togglePanel('chat')}>
                        <RoomIcon name="chat" size={19} /> Chat{unread && <span className={styles.unread} aria-label="New messages" />}
                    </button>
                    <button type="button" aria-expanded={panel === 'people'} onClick={() => togglePanel('people')}>
                        <RoomIcon name="people" size={19} /> People <span>{people.length}</span>
                    </button>
                    <Link className={styles.leave} to={backUrl}>Leave</Link>
                    {canEnd && <button type="button" onClick={() => setEndConfirm(!endConfirm)} aria-expanded={endConfirm}>End for all</button>}
                </div>
                {endConfirm && <div className={styles.endConfirm}>
                    <p>End this meeting for everyone? Meeting chat and the meeting whiteboard will clear.</p>
                    <button type="button" onClick={() => setEndConfirm(false)} disabled={busy}>Cancel</button>
                    <button type="button" className={styles.leave} onClick={end} disabled={busy}>{busy ? 'Ending…' : 'End meeting'}</button>
                </div>}
            </footer>
        </>}
    </section>;
}
