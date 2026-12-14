import { lazy, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { api } from '../../api';
import LazyPanel from '../../components/LazyPanel';
import Modal from '../../components/Modal';
import ProfileAvatar from '../account/avatars/ProfileAvatar';
import { RoomIcon } from '../rooms/RoomIdentity';
import MeetingChat from './MeetingChat';
import RoomViewLoading, { BoardLoading } from '../rooms/RoomViewLoading';
import MeetingControls, { ControlIcon, MeetingControl } from './MeetingControls';
import { CallAudio } from './MeetingMedia';
import MeetingStage, { PinParticipant } from './MeetingStage';
import { playCallAudio, useSpeaking } from './meetingAudio';
import { useMeeting } from './useMeeting';
import styles from './Meeting.module.css';

const MeetingBoard = lazy(() => import('./MeetingBoard'));
const RoomTasks = lazy(() => import('../tasks/RoomTasks'));
const VisualBoard = lazy(() => import('../visual-board/VisualBoard'));
const RoomWhiteboard = lazy(() => import('../whiteboard/RoomWhiteboard'));

const boards = [
    ['sketch', 'Meeting whiteboard', 'Clears when this meeting ends.', 'board'],
    ['saved', 'Room whiteboard', 'Choose a saved board to present.', 'board'],
];

const tools = [
    ['tasks', 'Tasks', 'Manage work for this room.', 'tasks'],
    ['visual', 'Visual Board', 'Open the room’s shared pins.', 'pin'],
];

const presentable = { sketch: 'Meeting whiteboard', saved: 'Room whiteboard', visual: 'Visual Board' };
const controlIcons = ['sharing', 'swap', 'keyboard'];

function PresentationItem({ screen = false, title, source, children }) {
    return <div className={styles.presentation}>
        <p role="status" className={styles.presentationStatus}>
            <span className={styles.presentationIcon}>
                {screen ? <ControlIcon kind="sharing" /> : <RoomIcon name="board" size={19} />}
            </span>
            <span className={styles.presentationCopy}>
                <strong>{source}</strong>
                <span>{title}</span>
            </span>
        </p>
        {children && <div className={styles.presentationActions}>{children}</div>}
    </div>;
}

function StopPresenting({ source, disabled, onClick }) {
    return <button type="button" className={styles.stopPresenting} aria-label={'Stop presenting ' + source}
        disabled={disabled} onClick={onClick}>Stop</button>;
}

function MeetingChoices({ title, choices, active, onChoose, onClose }) {
    return <Modal title={title} onClose={onClose} focusField={false} className={styles.meetingDialog}>
        <div className={styles.choices}>
            {choices.map(([value, name, description, icon, disabled]) => <button key={value} type="button"
                className={styles.choice} data-selected={active === value} disabled={disabled} onClick={() => onChoose(value)}>
                <span className={styles.choiceIcon}>{controlIcons.includes(icon) ? <ControlIcon kind={icon} /> : <RoomIcon name={icon} size={19} />}</span>
                <span className={styles.choiceContent}><strong>{name}</strong><small>{description}</small></span>
                {active === value && <span className={styles.choiceCurrent}>Open</span>}
            </button>)}
        </div>
    </Modal>;
}

export default function Meeting({ token, meetingId, room, members, revision, canEnd, backUrl, onRefresh }) {
    const meeting = useMeeting(token, meetingId);
    const [params] = useSearchParams();
    const [selectedTab, setTab] = useState('call');
    const [focus, setFocus] = useState(null);
    const roomBoardEnabled = room.settings.whiteboardEnabled;
    const presentation = meeting.presentation?.view === 'saved' && !roomBoardEnabled ? null : meeting.presentation;
    const tab = selectedTab === 'saved' && !roomBoardEnabled ? 'call' : selectedTab;
    const presenting = !!presentation && presentation.presenter === meeting.self;
    const savedBoardId = Number(params.get('whiteboard')) || null;
    const boardActive = tab === 'sketch' || tab === 'saved';
    const toolsActive = tab === 'tasks' || tab === 'visual';
    const [panel, setPanel] = useState(null);
    const sidebarId = useId();
    const presentationMenuId = useId();
    const presentationMenu = useRef(null);
    const panelTrigger = useRef(null);
    const shareControl = useRef(null);
    const stageBody = useRef(null);
    const [shortcutsEnabled, setShortcutsEnabled] = useState(true);
    const [dialog, setDialog] = useState(null);
    const [busy, setBusy] = useState(false);
    const [presentationBusy, setPresentationBusy] = useState(false);
    const [presentationError, setPresentationError] = useState('');
    const [notice, setNotice] = useState('');
    const [copied, setCopied] = useState(false);
    const [link, setLink] = useState('');
    const [blockedPlayers, setBlockedPlayers] = useState(() => new Set());
    const markPlaybackBlocked = useCallback((element, blocked) => {
        setBlockedPlayers(previous => {
            if (previous.has(element) === blocked) return previous;
            const next = new Set(previous);
            if (blocked) next.add(element);
            else next.delete(element);
            return next;
        });
    }, []);
    const microphones = useMemo(() => {
        const tracks = new Map();
        for (const [id, person] of Object.entries(meeting.people)) {
            const track = id === meeting.self ? meeting.localMedia.audio :
                person.microphone ? meeting.streams[id]?.getAudioTracks()[0] : null;
            if (track) tracks.set(id, track);
        }
        return tracks;
    }, [meeting.people, meeting.self, meeting.localMedia.audio, meeting.streams]);
    const { speaking, resume: resumeMeter } = useSpeaking(microphones);
    const ready = meeting.connection === 'connected';
    const ended = meeting.connection === 'ended';
    const people = Object.values(meeting.people).map(person =>
        person.id === meeting.self ? { ...person, ...meeting.status } : person);
    const sharingAvailable = Boolean(navigator.mediaDevices?.getDisplayMedia);
    const sharingScreen = meeting.status.sharing;
    const screenPresenters = people.filter(person => person.sharing);
    const pinnedId = focus?.kind === 'person' ? focus.id : null;
    const preferredPerson = people.find(person => person.id === focus?.id &&
        (focus.kind === 'person' || (focus.kind === 'screen' && person.sharing)));
    if (focus && !preferredPerson) setFocus(null);
    const mainPerson = tab === 'call' ? preferredPerson ??
        (!presentation ? screenPresenters.find(person => person.id !== meeting.self) ?? screenPresenters[0] : null) : null;
    const stageTool = tab === 'call' ? (!mainPerson && presentation?.view) || null : tab;
    const boardOnStage = stageTool === presentation?.view && (tab === 'call' || presenting) ? presentation : null;
    const [boardOpened, setBoardOpened] = useState(false);
    if (stageTool === 'sketch' && !boardOpened) setBoardOpened(true);
    const presentationCount = screenPresenters.length + Number(Boolean(presentation));
    const presentationLabel = sharingScreen || presenting ? 'You’re presenting' : 'Shared content';
    const canPresent = view => !presentation || (presenting && view !== presentation.view);
    const canPresentBoard = Boolean(presentable[tab] && canPresent(tab));
    const presentBoardDisabled = !ready || presentationBusy || (tab === 'saved' && !savedBoardId);
    const [latestRead, setLatestRead] = useState(null);
    const lastMessage = meeting.messages.at(-1)?.id;
    const unread = Boolean(lastMessage && lastMessage !== latestRead && panel !== 'chat');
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
        setTab(view);
        setDialog(null);
    }

    function selectPresentation(id) {
        presentationMenu.current?.hidePopover();
        setFocus(id ? { kind: 'screen', id } : null);
        openView('call');
    }

    function togglePin(id) {
        setFocus(pinnedId === id ? null : { kind: 'person', id });
        openView('call');
        if (panel === 'people') setPanel(null);
        requestAnimationFrame(() => {
            const target = stageBody.current?.querySelector(`[data-person="${CSS.escape(id)}"] [data-pin-button]`);
            target?.focus({ preventScroll: true });
        });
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

    function openBoard(view) {
        openView(view);
        if (view !== 'saved' && ready && !presentationBusy && canPresent(view)) presentBoard(view);
    }

    function positionPresentationMenu(event) {
        if ((event.newState ?? event.nativeEvent?.newState) !== 'open') return;
        const menu = event.currentTarget;
        const header = menu.closest('header');
        menu.style.setProperty('--presentation-menu-top', Math.ceil(header.getBoundingClientRect().bottom + 6) + 'px');
        (menu.querySelector('button:enabled') || menu).focus({ preventScroll: true });
    }

    function togglePanel(name, trigger) {
        if (panel === 'chat') setLatestRead(lastMessage);
        if (trigger) panelTrigger.current = trigger;
        setPanel(panel === name ? null : name);
    }

    function closePanel() {
        togglePanel(panel);
        panelTrigger.current?.focus({ preventScroll: true });
    }

    function chooseTool(view) {
        if (view === 'sharing') meeting.toggle('sharing');
        else if (view === 'swap') meeting.switchCamera();
        else if (view === 'shortcuts') setShortcutsEnabled(enabled => !enabled);
        else if (view === 'visual') return openBoard(view);
        else return openView(view);
        setDialog(null);
    }

    function unmutePlayback() {
        blockedPlayers.forEach(element => playCallAudio(element, markPlaybackBlocked));
    }

    return <section className={styles.meeting} aria-label="Room meeting" onClickCapture={resumeMeter} onKeyDownCapture={resumeMeter}>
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
                {!ended && <>
                    {presentationCount > 0 && <MeetingControl kind="presentation" className={styles.presentationControl}
                        label="Presentation controls" data-active popoverTarget={presentationMenuId} aria-haspopup="dialog">
                        <ControlIcon kind="sharing" />
                        <span className={styles.presentationLabel}>{presentationLabel}</span>
                        {presentationCount > 1 && <span className={styles.presentationCount}>{presentationCount}</span>}
                    </MeetingControl>}
                    <span className={styles.srOnly} role="status">
                        {presentationCount ? presentationLabel + (presentationCount > 1 ? `. ${presentationCount} presentations active.` : '.') : ''}
                    </span>
                    {presentationCount > 0 && <div ref={presentationMenu} id={presentationMenuId} popover="auto" role="dialog" tabIndex={-1}
                        aria-labelledby={presentationMenuId + '-title'} className={styles.presentationMenu} onToggle={positionPresentationMenu}>
                        <h2 id={presentationMenuId + '-title'}>Presentation controls</h2>
                        {screenPresenters.map(person => <PresentationItem key={person.id} screen source="Screen share"
                            title={person.id === meeting.self ? 'You’re presenting' : person.name}>
                            {mainPerson?.id !== person.id && <button type="button" className={styles.presentationButton}
                                aria-label={`View ${person.name}’s screen`}
                                onClick={() => selectPresentation(person.id)}>View</button>}
                            {person.id === meeting.self && <StopPresenting source="screen share" onClick={() => {
                                presentationMenu.current?.hidePopover();
                                meeting.toggle('sharing');
                                shareControl.current?.focus({ preventScroll: true });
                            }} />}
                        </PresentationItem>)}
                        {presentation && <PresentationItem title={presenting ? 'You’re presenting' : presentation.name + ' is presenting'}
                            source={presentable[presentation.view]}>
                            {!boardOnStage && <button type="button" className={styles.presentationButton}
                                onClick={() => selectPresentation()}>View board</button>}
                            {presenting && <StopPresenting source={presentable[presentation.view].toLowerCase()}
                                disabled={!ready || presentationBusy} onClick={() => {
                                    presentationMenu.current?.hidePopover();
                                    presentBoard(null);
                                }} />}
                        </PresentationItem>}
                    </div>}
                    <MeetingControl kind="copy" label={copied ? 'Meeting link copied' : 'Copy meeting link'}
                        className={styles.headerControl} data-active={copied} onClick={copyLink}>
                        <RoomIcon name="link" size={19} />
                    </MeetingControl>
                    <span className={styles.srOnly} role="status">{copied ? 'Meeting link copied' : ''}</span>
                    <MeetingControl kind="participants" label={(panel === 'people' ? 'Hide' : 'Show') + ' participants (' + people.length + ')'}
                        className={styles.participantControl} aria-expanded={panel === 'people'} aria-controls={sidebarId}
                        onClick={event => togglePanel('people', event.currentTarget)}>
                        {people.length > 0 ? <span className={styles.participantAvatars} aria-hidden="true">
                            {people.slice(0, 2).map(person => <ProfileAvatar key={person.id} avatar={person.avatar} name={person.name} />)}
                        </span> : <RoomIcon name="people" size={19} />}
                        <span className={styles.participantTotal}>{people.length}</span>
                    </MeetingControl>
                </>}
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
                    onClick={() => roomBoardEnabled ? setDialog('whiteboard') : openBoard('sketch')}>
                    <RoomIcon name="board" size={18} />
                    <span>{!roomBoardEnabled && canPresent('sketch') ? 'Share whiteboard' : 'Whiteboard'}</span>
                    {roomBoardEnabled && <RoomIcon name="down" size={13} />}
                </button>
                <button type="button" data-selected={toolsActive} aria-haspopup="dialog"
                    disabled={!ready && !toolsActive} onClick={() => setDialog('tools')}>
                    <RoomIcon name="tools" size={17} /> <span>Tools</span><RoomIcon name="down" size={13} />
                </button>
                {canPresentBoard && <button type="button" className={styles.presentBoard}
                    aria-label="Present board to the meeting" disabled={presentBoardDisabled} onClick={() => presentBoard(tab)}>
                    <ControlIcon kind="sharing" /> <span>Present board</span>
                </button>}
            </nav>
            {Object.entries(meeting.streams).map(([id, stream]) => {
                const track = stream.getAudioTracks()[0];
                return track && <CallAudio key={id} track={track} onBlocked={markPlaybackBlocked} />;
            })}
            {blockedPlayers.size > 0 && <div className={styles.playbackNotice}><button type="button" onClick={unmutePlayback}>Enable call audio</button></div>}
            {presentationError && <p className={styles.feedback} role="alert">{presentationError}</p>}
            <div ref={stageBody} className={styles.body} data-panel={!!panel}>
                <MeetingStage meeting={meeting} people={sorted} mainPerson={mainPerson} pinnedId={pinnedId} onPin={togglePin}
                    microphones={microphones} speaking={speaking} toolOpen={Boolean(stageTool)}>
                    {boardOpened && meeting.boardSocket && <div className={styles.toolContent} hidden={stageTool !== 'sketch'}>
                        <LazyPanel resetKey={meetingId} fallback={<BoardLoading />}>
                            <MeetingBoard room={room} socket={meeting.boardSocket} active={stageTool === 'sketch'}
                                autoFit={Boolean(boardOnStage && !presenting)} />
                        </LazyPanel>
                    </div>}
                    {stageTool === 'sketch' && !meeting.boardSocket && <div className={styles.toolContent}><BoardLoading /></div>}
                    {stageTool && stageTool !== 'sketch' && <div className={styles.toolContent}>
                        <LazyPanel resetKey={stageTool} fallback={<RoomViewLoading
                            view={stageTool === 'saved' ? 'board' : stageTool === 'visual' ? 'visual-board' : stageTool} />}>
                            {stageTool === 'saved' ? <RoomWhiteboard room={room} revision={revision} inMeeting
                                presentedBoardId={boardOnStage?.boardId} autoFit={Boolean(boardOnStage && !presenting)} /> :
                                    stageTool === 'tasks' ? <RoomTasks room={room} members={members} /> :
                                        <VisualBoard room={room} members={members} revision={revision} />}
                        </LazyPanel>
                    </div>}
                </MeetingStage>
                <aside className={styles.sidePanel} id={sidebarId} hidden={!panel} aria-label={panel === 'chat' ? 'Meeting chat' : 'Participants'}>
                    <header>
                        <h2>{panel === 'chat' ? 'Meeting chat' : `Participants (${people.length})`}</h2>
                        <button className={styles.iconButton} type="button" onClick={closePanel} aria-label="Close meeting sidebar">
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
                                <span className={styles.personActions}>
                                    {person.sharing && <span title="Sharing screen" aria-label="Sharing screen"><ControlIcon kind="sharing" /></span>}
                                    {!person.microphone && <span className={styles.muted} title="Muted" aria-label="Muted">
                                        <ControlIcon kind="microphone" off />
                                    </span>}
                                    <PinParticipant person={person} pinned={pinnedId === person.id} onPin={togglePin} />
                                </span>
                            </li>)}
                    </ul>}
                </aside>
            </div>
            <MeetingControls meeting={meeting} ready={ready} sharingAvailable={sharingAvailable} shareControl={shareControl}
                shortcutsEnabled={shortcutsEnabled && tab === 'call' && !stageTool} sidebarId={sidebarId} chatOpen={panel === 'chat'} unread={unread}
                onChat={event => togglePanel('chat', event.currentTarget)}
                onLeave={() => { setNotice(''); setDialog('leave'); }} />
            {dialog === 'whiteboard' && <MeetingChoices title="Whiteboards" choices={boards.map(([view, name, description, icon]) =>
                [view, view === 'sketch' && canPresent(view) ? 'Share meeting whiteboard' : name, description, icon])}
                active={tab} onChoose={openBoard} onClose={() => setDialog(null)} />}
            {dialog === 'tools' && <MeetingChoices title="Meeting tools" choices={[
                ...tools.map(([view, name, description, icon]) => view === 'visual' && canPresent(view)
                    ? [view, 'Share Visual Board', 'Show the room’s shared pins in the call.', icon]
                    : [view, name, description, icon]),
                ...(sharingAvailable ? [['sharing', sharingScreen ? 'Stop screen sharing' : 'Share screen',
                    'Share a screen, window, or tab with the call.', 'sharing', !ready && !sharingScreen]] : []),
                ...(meeting.canSwitchCamera ? [['swap', 'Switch camera', 'Use another camera on this device.',
                    'swap', !ready || meeting.switchingCamera]] : []),
                ['shortcuts', shortcutsEnabled ? 'Turn off call shortcuts' : 'Turn on call shortcuts',
                    'Use single keys for controls in the Call view.', 'keyboard'],
            ]} active={tab} onChoose={chooseTool} onClose={() => setDialog(null)} />}
            {dialog === 'leave' && <Modal title="Leave call?" onClose={() => setDialog(null)}
                busy={busy} focusField={false} className={styles.meetingDialog}>
                <p className={styles.dialogText}>You’ll return to the room. Everyone else can stay in the call.</p>
                <div className={styles.dialogActions}>
                    <button type="button" className={styles.dialogQuiet} onClick={() => setDialog(null)} disabled={busy}>Cancel</button>
                    {busy ? <button type="button" className={styles.dialogPrimary} disabled>Leave meeting</button> :
                        <Link className={styles.dialogPrimary} to={backUrl}>Leave meeting</Link>}
                </div>
                {canEnd && <div className={styles.endOption}>
                    <p>Ending the call for everyone clears the meeting chat and whiteboard.</p>
                    <button type="button" className={styles.dialogEnd} onClick={end} disabled={busy}>
                        <RoomIcon name="hangup" size={17} /> {busy ? 'Ending…' : 'End for everyone'}
                    </button>
                </div>}
                {notice && <p role="alert" className={styles.dialogError}>{notice}</p>}
            </Modal>}
        </>}
    </section>;
}
