import { useEffect, useRef, useState } from 'react';
import { RoomIcon } from '../rooms/RoomIdentity';
import styles from './Meeting.module.css';

const controlPaths = {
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
        <path d={off ? offPaths[kind] : controlPaths[kind]} />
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

export default function MeetingControls({ meeting, ready, shortcutsEnabled, sharingAvailable, shareControl, chatOpen, unread, sidebarId, onChat, onLeave }) {
    const bar = useRef(null);
    useEffect(() => {
        if (!shortcutsEnabled) return;
        function handleShortcut(event) {
            if (event.defaultPrevented || event.repeat || event.isComposing || event.altKey || event.ctrlKey
                || event.metaKey || event.shiftKey || event.key.length !== 1 || document.querySelector('dialog[open]')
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

    const { microphone, camera, hand, sharing } = meeting.status;
    const shortcut = key => shortcutsEnabled ? key : undefined;

    return <footer className={styles.footer} aria-label="Call controls">
        <div className={styles.controlRail} ref={bar}>
            <MeetingControl kind="microphone" label={microphone ? 'Turn off microphone' : 'Turn on microphone'}
                shortcut={shortcut('m')} data-off={!microphone} disabled={!ready && !microphone}
                onClick={() => meeting.toggle('microphone')}>
                <ControlIcon kind="microphone" off={!microphone} />
            </MeetingControl>
            <MeetingControl kind="camera" label={camera ? 'Turn off camera' : 'Turn on camera'}
                shortcut={shortcut('v')} data-off={!camera} disabled={(!ready && !camera) || meeting.switchingCamera}
                onClick={() => meeting.toggle('camera')}>
                <ControlIcon kind="camera" off={!camera} />
            </MeetingControl>
            {meeting.canSwitchCamera && <MeetingControl kind="swap"
                label={meeting.switchingCamera ? 'Switching camera…' : 'Switch camera'}
                disabled={!ready || meeting.switchingCamera} onClick={meeting.switchCamera}>
                <ControlIcon kind="swap" />
            </MeetingControl>}
            {sharingAvailable && <MeetingControl kind="sharing" label={sharing ? 'Stop presenting' : 'Share your screen'} ref={shareControl}
                shortcut={shortcut('s')} data-active={sharing} disabled={!ready && !sharing}
                onClick={() => meeting.toggle('sharing')}>
                <ControlIcon kind="sharing" />
            </MeetingControl>}
            <MeetingControl kind="hand" label={hand ? 'Lower hand' : 'Raise hand'}
                shortcut={shortcut('h')} data-active={hand} disabled={!ready} onClick={() => meeting.toggle('hand')}>
                <ControlIcon kind="hand" />
            </MeetingControl>
            <MeetingControl kind="chat" label={chatOpen ? 'Close meeting chat' : unread ? 'Open meeting chat (unread)' : 'Open meeting chat'}
                shortcut={shortcut('c')} aria-expanded={chatOpen} aria-controls={sidebarId} onClick={onChat}>
                <RoomIcon name="chat" size={21} />
                {unread && <span className={styles.unread} aria-hidden="true" />}
            </MeetingControl>
            <MeetingControl kind="leave" label="Leave call" aria-haspopup="dialog" className={styles.leaveControl}
                onClick={onLeave}>
                <RoomIcon name="hangup" size={23} />
            </MeetingControl>
        </div>
    </footer>;
}
