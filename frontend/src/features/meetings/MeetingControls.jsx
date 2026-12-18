import { useEffect, useId, useRef, useState } from 'react';
import { RoomIcon } from '../rooms/RoomIdentity';
import styles from './Meeting.module.css';

const controlPaths = {
    options: 'M12 5h.01M12 12h.01M12 19h.01',
    info: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 11v5m0-9v.2',
    speaking: 'M5 10v4m4-8v12m5-15v18m5-12v6',
    pin: 'm15 3 6 6-3 1-3 3v3l-1 1-3-3-6 6m4-10-3-3 1-1h3l3-3 1-1Z',
    unpin: 'm13 5 2-2 6 6-3 1-2 2m-1 3v1l-1 1-3-3-6 6m4-10-3-3 1-1h1M3 3l18 18',
    expand: 'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5',
    collapse: 'M4 9h5V4m11 5h-5V4M9 20v-5H4m11 5v-5h5',
    microphone: 'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 10v1a7 7 0 0 0 14 0v-1m-7 8v4m-3 0h6',
    camera: 'M3 6h12v12H3zM15 10l6-4v12l-6-4',
    swap: 'M7 7h2l1.4-2h3.2L15 7h2a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2zM15 12a3 3 0 0 0-5.1-2.1L8.5 11m0-2v2h2m-1.5 1a3 3 0 0 0 5.1 2.1l1.4-1.1m0 2v-2h-2',
    sharing: 'M3 4h18v13H3zM8 21h8m-4-4v4m0-13v5m-3-2 3-3 3 3',
    hand: 'M7 12V7a1.5 1.5 0 0 1 3 0v3-6a1.5 1.5 0 0 1 3 0v6-5a1.5 1.5 0 0 1 3 0v5-3a1.5 1.5 0 0 1 3 0v7a7 7 0 0 1-13 3l-2-4a1.5 1.5 0 0 1 3-1z',
    keyboard: 'M4 6h16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zm2 4h.01m4 0h.01m4 0h.01m4 0h.01M7 14h10',
};

const offPaths = {
    microphone: 'M9 9v2a3 3 0 0 0 5.1 2.1M9 5a3 3 0 0 1 6 0v5M5 10v1a7 7 0 0 0 11.9 5M19 10v1a7 7 0 0 1-.5 2.6M12 18v4m-3 0h6',
    camera: 'M8 6h5a2 2 0 0 1 2 2v4M3.5 7A2 2 0 0 0 3 8v8a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2m0-6 6-4v12l-2.4-1.6',
};

export function ControlIcon({ kind, off }) {
    return <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8"
        strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path strokeWidth={kind === 'options' ? 3.5 : undefined} d={off ? offPaths[kind] : controlPaths[kind]} />
        {off && <path d="M3 3l18 18" />}
    </svg>;
}

export function MeetingControl({ label, shortcut, kind, className, children, ...buttonProps }) {
    const [hint, setHint] = useState(false);
    useEffect(() => {
        if (!hint) return;
        function dismiss(event) {
            if (event.key === 'Escape') setHint(false);
        }
        document.addEventListener('keydown', dismiss);
        return () => document.removeEventListener('keydown', dismiss);
    }, [hint]);

    return <span className={styles.control} data-control={kind} data-hint={hint}
        onPointerEnter={event => { if (event.pointerType !== 'touch') setHint(true); }}
        onPointerLeave={() => setHint(false)}
        onFocus={event => { if (event.target.matches(':focus-visible')) setHint(true); }}
        onBlur={() => setHint(false)}>
        <button type="button" className={className ? styles.controlButton + ' ' + className : styles.controlButton}
            aria-label={label} aria-keyshortcuts={shortcut?.toUpperCase()} {...buttonProps}>{children}</button>
        <span className={styles.controlHint} aria-hidden="true">
            {label}{shortcut && <span className={styles.hintKey}> ({shortcut})</span>}
        </span>
    </span>;
}

function DeviceOptions({ kind, label, meeting, ready, shortcut }) {
    const menuId = useId();
    const menu = useRef(null);
    const trigger = useRef(null);
    const [open, setOpen] = useState(false);
    const selected = meeting.inputSelection[kind];
    const enabled = meeting.status[kind];
    const busy = meeting.inputBusy[kind];
    const camera = kind === 'camera';
    const devices = meeting.inputDevices.filter(device => device.kind === (camera ? 'videoinput' : 'audioinput'));
    const inputs = devices.filter(device => device.deviceId && device.deviceId !== 'default');
    const defaultLabel = (selected.id === '' && enabled && selected.label)
        || devices.find(device => device.deviceId === 'default')?.label;
    const options = [
        { id: '', name: 'System default', note: defaultLabel },
        ...inputs.map(({ deviceId, label: name }, index) => ({ id: deviceId, name: name || label + ' ' + (index + 1) })),
    ];
    if (selected.id && !options.some(option => option.id === selected.id)) {
        options.push({ id: selected.id, name: selected.label || 'Selected ' + label.toLowerCase(), note: 'Unavailable', unavailable: true });
    }

    function positionMenu() {
        const panel = menu.current;
        const button = trigger.current;
        if (!panel?.matches(':popover-open') || !button) return;
        const anchor = button.getBoundingClientRect();
        panel.style.left = Math.max(8, Math.min(anchor.left, window.innerWidth - panel.offsetWidth - 8)) + 'px';
        panel.style.bottom = Math.max(8, window.innerHeight - anchor.top + 9) + 'px';
        panel.style.maxHeight = Math.max(48, anchor.top - 17) + 'px';
    }

    useEffect(() => {
        if (!open) return;
        window.addEventListener('resize', positionMenu);
        window.visualViewport?.addEventListener('resize', positionMenu);
        return () => {
            window.removeEventListener('resize', positionMenu);
            window.visualViewport?.removeEventListener('resize', positionMenu);
        };
    }, [open]);

    function onToggle(event) {
        const expanded = (event.newState ?? event.nativeEvent?.newState) === 'open';
        setOpen(expanded);
        if (!expanded) return;
        positionMenu();
        meeting.refreshDevices();
        const first = menu.current.querySelector('button[aria-pressed="true"]:enabled') || menu.current.querySelector('button');
        first?.focus({ preventScroll: true });
    }

    return <div className={styles.deviceGroup} data-off={!enabled}>
        <MeetingControl kind={kind + '-options'} label={label + ' options'} className={styles.deviceArrow}
            ref={trigger} popoverTarget={menuId} aria-expanded={open} aria-controls={menuId}
            aria-haspopup="dialog" disabled={!ready}>
            <RoomIcon name="down" size={15} />
        </MeetingControl>
        <MeetingControl kind={kind} label={'Turn ' + (enabled ? 'off ' : 'on ') + label.toLowerCase()}
            shortcut={shortcut} data-off={!enabled} disabled={(!ready && !enabled) || busy}
            onClick={() => meeting.toggle(kind)}>
            <ControlIcon kind={kind} off={!enabled} />
        </MeetingControl>
        <div className={styles.deviceMenu} id={menuId} ref={menu} popover="auto" role="dialog"
            data-meeting-device-popover aria-labelledby={menuId + '-title'} onToggle={onToggle}>
            <div className={styles.deviceMenuTitle} id={menuId + '-title'}><ControlIcon kind={kind} /> {label}</div>
            <div className={styles.deviceOptions}>
                {options.map(option => <button key={option.id} type="button" aria-pressed={option.id === selected.id}
                    aria-disabled={busy || undefined} disabled={option.unavailable} onClick={() => {
                        if (!busy && selected.id !== option.id) meeting.selectInput(kind, option.id);
                    }}>
                    <span className={styles.deviceName}><strong>{option.name}</strong>{option.note && <small>{option.note}</small>}</span>
                    {option.id === selected.id && <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"
                        fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="m5 12 4 4L19 6" />
                    </svg>}
                </button>)}
            </div>
            {!inputs.length && !defaultLabel && <p className={styles.deviceNote}>
                Device names appear after you allow {label.toLowerCase()} access.
            </p>}
            {camera && meeting.canSwitchCamera && <button type="button" className={styles.deviceSwitch}
                aria-disabled={busy || undefined} onClick={() => { if (!busy) meeting.switchCamera(); }}>
                <ControlIcon kind="swap" /> Switch camera
            </button>}
            {busy && <p className={styles.deviceNote} role="status">Updating {label.toLowerCase()}…</p>}
        </div>
    </div>;
}

const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

function MeetingIdentity({ roomName }) {
    const [now, setNow] = useState(() => new Date());
    useEffect(() => {
        const timer = setInterval(() => setNow(new Date()), 10000);
        return () => clearInterval(timer);
    }, []);
    return <div className={styles.identity}>
        <time>{clock.format(now)}</time>
        <h1 title={roomName}>{roomName}</h1>
    </div>;
}

export default function MeetingControls({ meeting, ready, shortcutsEnabled, sharingAvailable, shareControl,
    roomName, count, panel, unread, sidebarId, onPanel, onLeave, onTools, onMore, toolOpen }) {
    const chatOpen = panel === 'chat';
    const bar = useRef(null);
    useEffect(() => {
        if (!shortcutsEnabled) return;
        function handleShortcut(event) {
            if (event.defaultPrevented || event.repeat || event.isComposing || event.altKey || event.ctrlKey
                || event.metaKey || event.shiftKey || event.key.length !== 1 || document.querySelector('dialog[open], [popover][role="dialog"]:popover-open')
                || event.target.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]')) return;

            const shortcut = CSS.escape(event.key.toUpperCase());
            const control = bar.current?.querySelector('button[aria-keyshortcuts="' + shortcut + '"]:enabled');
            if (!control) return;
            event.preventDefault();
            event.stopPropagation();
            control.click();
        }
        document.addEventListener('keydown', handleShortcut);
        return () => document.removeEventListener('keydown', handleShortcut);
    }, [shortcutsEnabled]);

    const { hand, sharing } = meeting.status;
    const shortcut = key => shortcutsEnabled ? key : undefined;

    return <footer className={styles.footer} aria-label="Call controls" ref={bar}>
        <MeetingIdentity roomName={roomName} />
        <div className={styles.dock}>
            <div className={styles.controlRail}>
                <div className={styles.deviceControls}>
                    <DeviceOptions kind="microphone" label="Microphone" meeting={meeting} ready={ready} shortcut={shortcut('m')} />
                    <DeviceOptions kind="camera" label="Camera" meeting={meeting} ready={ready} shortcut={shortcut('v')} />
                </div>
                <div className={styles.callActions}>
                    {sharingAvailable && <MeetingControl kind="sharing" label={sharing ? 'Stop presenting' : 'Share your screen'} ref={shareControl}
                        shortcut={shortcut('s')} data-active={sharing} disabled={!ready && !sharing}
                        onClick={() => meeting.toggle('sharing')}>
                        <ControlIcon kind="sharing" />
                    </MeetingControl>}
                    <MeetingControl kind="hand" label={hand ? 'Lower hand' : 'Raise hand'}
                        shortcut={shortcut('h')} data-active={hand} disabled={!ready} onClick={() => meeting.toggle('hand')}>
                        <ControlIcon kind="hand" />
                    </MeetingControl>
                    <MeetingControl kind="options" label="More options" aria-haspopup="dialog" onClick={onMore}>
                        <ControlIcon kind="options" />
                    </MeetingControl>
                    <MeetingControl kind="leave" label="Leave call" aria-haspopup="dialog" className={styles.leaveControl}
                        onClick={onLeave}>
                        <RoomIcon name="hangup" size={23} />
                    </MeetingControl>
                </div>
            </div>
            <div className={styles.panelControls}>
                <MeetingControl kind="info" label="Meeting details" aria-expanded={panel === 'info'}
                    aria-controls={sidebarId} onClick={event => onPanel('info', event.currentTarget)}>
                    <ControlIcon kind="info" />
                </MeetingControl>
                <MeetingControl kind="participants" label={(panel === 'people' ? 'Hide' : 'Show') + ' participants (' + count + ')'}
                    aria-expanded={panel === 'people'} aria-controls={sidebarId} onClick={event => onPanel('people', event.currentTarget)}>
                    <RoomIcon name="people" size={23} />
                    <span className={styles.participantTotal} aria-hidden="true">{count}</span>
                </MeetingControl>
                <MeetingControl kind="chat" label={chatOpen ? 'Close meeting chat' : unread ? 'Open meeting chat (unread)' : 'Open meeting chat'}
                    shortcut={shortcut('c')} aria-expanded={chatOpen} aria-controls={sidebarId} onClick={event => onPanel('chat', event.currentTarget)}>
                    <RoomIcon name="chat" size={21} />
                    {unread && <span className={styles.unread} aria-hidden="true" />}
                </MeetingControl>
                <MeetingControl kind="tools" label="Meeting tools" aria-haspopup="dialog" data-active={toolOpen}
                    disabled={!ready && !toolOpen} onClick={onTools}>
                    <RoomIcon name="tools" size={22} />
                </MeetingControl>
            </div>
        </div>
    </footer>;
}
