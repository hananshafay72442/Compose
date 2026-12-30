import { QRCodeSVG } from 'qrcode.react';
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { routePaths } from '../../app/routePaths';
import composeQrMark from '../../brand/logo/icons/compose-black.svg?inline';
import Modal from '../../components/Modal';
import { useAccount } from '../account/AccountContext';
import { messagePlainText } from '../messaging/messageFormatting';
import { chatTimeLabel } from '../../pages/chats/chatInbox';
import { trackConversationScroll } from './conversationScroll';
import { RoomIcon, RoomMark } from './RoomIdentity';
import styles from './RoomWorkspace.module.css';
import mobile from './MobileRoomOverview.module.css';

function useOrderedGroups(groups) {
    return useMemo(() => [...groups].sort((a, b) => (b.lastMessage?.id ?? 0) - (a.lastMessage?.id ?? 0)), [groups]);
}

function Search({ label, value, onChange }) {
    return <label data-search-field className={styles.search}><RoomIcon name="search" size={17} />
        <input type="search" aria-label={label} placeholder={label} value={value}
            onChange={event => onChange(event.target.value)} />
    </label>;
}

function ConversationList({ groups, search, selected, userId, groupUrl, onChoose, fromOverview, mobileDetails }) {
    const query = search.trim().toLocaleLowerCase();
    const visible = query ? groups.filter(group => group.name.toLocaleLowerCase().includes(query)) : groups;
    return <nav ref={trackConversationScroll} className={styles.conversationList} aria-label="Choose a group">
        {visible.map(group => {
            const last = group.lastMessage;
            const details = mobileDetails?.get(group.id);
            const preview = last && `${last.senderId === userId ? 'You' : last.senderName}: ${details?.text ?? last.text}`;
            return <Link key={group.id} to={groupUrl(group.id)} preventScrollReset onClick={onChoose}
                state={fromOverview ? { fromRoomOverview: true } : undefined}
                aria-current={selected === group.id ? 'page' : undefined} className={styles.groupLink}>
                <RoomMark name={group.name} id={group.id} className={styles.groupAvatar} />
                <span className={styles.groupText}>
                    <strong className={styles.groupName}>{group.name}</strong>
                    {details?.time && <time className={styles.groupTime} dateTime={last.createdAt}>
                        {details.time}
                    </time>}
                    {(last || mobileDetails) && <span className={styles.groupPreview}>{preview || 'No messages yet'}</span>}
                </span>
            </Link>;
        })}
        {visible.length === 0 && <p className={styles.noGroups} role="status">{query ? 'No groups match your search.' : 'No conversations yet.'}</p>}
    </nav>;
}

export function MobileConversations({ groups, userId, groupUrl, onNew, fromOverview }) {
    const ordered = useOrderedGroups(groups);
    const { settings } = useAccount();
    const zone = settings?.timezone || undefined;
    const mobileDetails = useMemo(() => {
        const dateFormat = new Intl.DateTimeFormat('en-GB', { timeZone: zone });
        const now = new Date();
        return new Map(groups.map(({ id, lastMessage }) => [id, {
            text: lastMessage?.text ? messagePlainText(lastMessage.text) || lastMessage.text : '',
            time: lastMessage?.createdAt && chatTimeLabel(lastMessage.createdAt, zone, now, dateFormat),
        }]));
    }, [groups, zone]);
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState('');
    const input = useRef(null);
    const toggle = useRef(null);
    const searchId = useId();

    useLayoutEffect(() => {
        if (!open) return;
        const field = input.current;
        field.focus({ preventScroll: true });
        // The keyboard can shrink the room after the browser has focused the field.
        function keepSearchVisible() {
            if (document.activeElement === field) field.scrollIntoView({ block: 'nearest' });
        }
        window.visualViewport?.addEventListener('resize', keepSearchVisible);
        return () => window.visualViewport?.removeEventListener('resize', keepSearchVisible);
    }, [open]);

    function closeSearch() {
        toggle.current.focus({ preventScroll: true });
        setOpen(false);
        setSearch('');
    }

    return <section className={mobile.conversations} aria-labelledby="mobile-room-conversations">
        <div className={mobile.heading} data-tour="room-conversations" data-searching={open || undefined}
            onKeyDown={event => {
                if (open && event.key === 'Escape' && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    closeSearch();
                }
            }}>
            <h2 id="mobile-room-conversations">Conversations</h2>
            <div className={mobile.searchReveal} inert={!open} aria-hidden={!open}>
                <label data-search-field>
                    <RoomIcon name="search" size={18} />
                    <input id={searchId} ref={input} type="search" aria-label="Search groups" placeholder="Search groups"
                        value={search} onChange={event => setSearch(event.target.value)} />
                </label>
            </div>
            <button className={mobile.searchToggle} type="button" ref={toggle} aria-controls={searchId}
                aria-expanded={open} aria-label={open ? 'Close group search' : 'Search groups'}
                onClick={() => open ? closeSearch() : setOpen(true)}>
                {open ? <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                    strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
                    : <RoomIcon name="search" />}
            </button>
        </div>
        <ConversationList groups={ordered} search={search} userId={userId} groupUrl={groupUrl} fromOverview={fromOverview}
            mobileDetails={mobileDetails} />
        {onNew && <button type="button" className={mobile.newGroup} onClick={onNew} aria-haspopup="dialog"
            aria-label="New group" title="New group">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M5.5 3.5h13A3.5 3.5 0 0 1 22 7v9a3.5 3.5 0 0 1-3.5 3.5H9L4 22a.7.7 0 0 1-1-.63V18.5A3.5 3.5 0 0 1 2 16V7a3.5 3.5 0 0 1 3.5-3.5Z" />
                <path d="M12 8v7m-3.5-3.5h7" stroke="var(--action)" strokeWidth="2.2" strokeLinecap="round" />
            </svg>
        </button>}
    </section>;
}

function ConversationPicker({ groups, selected, userId, groupUrl, onNew, onOpenLatest }) {
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState('');
    const pickerId = useId();
    const root = useRef(null);
    const trigger = useRef(null);
    const picker = useRef(null);
    const hovering = useRef(false);
    const leaveTimer = useRef(null);

    const dismiss = useCallback((restoreFocus = false) => {
        clearTimeout(leaveTimer.current);
        if (restoreFocus && picker.current?.contains(document.activeElement)) {
            trigger.current?.focus({ preventScroll: true });
        }
        setOpen(false);
        setSearch('');
    }, []);

    useEffect(() => () => clearTimeout(leaveTimer.current), []);
    useEffect(() => {
        if (!open) return;
        function closeOutside(event) {
            if (!root.current?.contains(event.target)) dismiss();
        }
        function closeOnEscape(event) {
            if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector('dialog[open][aria-modal="true"]')) return;
            event.preventDefault();
            dismiss(true);
        }
        document.addEventListener('pointerdown', closeOutside);
        document.addEventListener('keydown', closeOnEscape);
        return () => {
            document.removeEventListener('pointerdown', closeOutside);
            document.removeEventListener('keydown', closeOnEscape);
        };
    }, [open, dismiss]);

    return <div className={styles.quickConversations} ref={root}
        onPointerEnter={event => {
            if (event.pointerType === 'touch') return;
            hovering.current = true;
            clearTimeout(leaveTimer.current);
            setOpen(true);
        }}
        onPointerLeave={() => {
            hovering.current = false;
            clearTimeout(leaveTimer.current);
            leaveTimer.current = setTimeout(() => {
                if (!picker.current?.contains(document.activeElement)) dismiss();
            }, 180);
        }}
        onBlur={event => {
            if (!hovering.current && !event.currentTarget.contains(event.relatedTarget)) dismiss();
        }}>
        <button type="button" ref={trigger} className={`${styles.iconButton} ${styles.quickChatButton}`}
            aria-label="Conversations" aria-expanded={open} aria-controls={pickerId} aria-current={selected != null ? 'page' : undefined}
            onFocus={event => { if (event.currentTarget.matches(':focus-visible')) setOpen(true); }}
            onKeyDown={event => {
                if (event.key !== 'ArrowDown') return;
                event.preventDefault();
                setOpen(true);
                requestAnimationFrame(() => picker.current?.querySelector('input')?.focus());
            }}
            onClick={() => { dismiss(); onOpenLatest(groups[0]?.id); }}>
            <RoomIcon name="chat" />
        </button>
        <section ref={picker} id={pickerId} className={styles.conversationPicker} hidden={!open} aria-labelledby={pickerId + '-title'}>
            {open && <>
                <div className={styles.groupHeading}>
                    <h2 id={pickerId + '-title'}>Conversations</h2>
                    {onNew && <button type="button" className={styles.addGroup} aria-label="New group" title="New group"
                        onClick={() => { dismiss(true); onNew(); }}><RoomIcon name="add" /></button>}
                    <button type="button" className={styles.closePicker} aria-label="Close conversations"
                        onClick={() => dismiss(true)}>
                        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                            strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
                    </button>
                </div>
                <Search label="Search groups" value={search} onChange={setSearch} />
                <ConversationList groups={groups} search={search} selected={selected} userId={userId}
                    groupUrl={groupUrl} onChoose={() => dismiss(true)} />
            </>}
        </section>
    </div>;
}

export default function RoomConversations({ groups, selected, userId, groupUrl, onNew, onOpenLatest, compact, children }) {
    const [search, setSearch] = useState('');
    const ordered = useOrderedGroups(groups);

    return <aside className={styles.groups} id="room-sidebar" aria-label="Room sidebar" data-compact={compact || undefined}>
        {compact ? <ConversationPicker groups={ordered} selected={selected} userId={userId} groupUrl={groupUrl}
            onNew={onNew} onOpenLatest={onOpenLatest} /> : <>
            <div className={styles.groupHeading}>
                <h2>Conversations</h2>
                {onNew && <button type="button" className={styles.addGroup} onClick={onNew} aria-label="New group"
                    title="New group"><RoomIcon name="add" /></button>}
            </div>
            <Search label="Search groups" value={search} onChange={setSearch} />
            <ConversationList groups={ordered} search={search} selected={selected} userId={userId} groupUrl={groupUrl} />
        </>}
        {children}
    </aside>;
}

export function RoomInvite({ room, onClose }) {
    const [copyFeedback, setCopyFeedback] = useState(null);
    const [showQrCode, setShowQrCode] = useState(true);
    const qrCodeId = useId();
    const inviteCode = room.inviteCode || room.token;
    const inviteUrl = `${window.location.origin}${routePaths.joinRoom}?token=${encodeURIComponent(inviteCode)}`;
    async function copyInvite(value, label) {
        try { await navigator.clipboard.writeText(value); setCopyFeedback({ message: label + ' copied.' }); }
        catch { setCopyFeedback({ message: 'Select and copy the ' + label.toLowerCase() + ' below.', value }); }
    }
    return <Modal title="Invite to room" onClose={onClose} focusField={false}>
        <div className={styles.inviteContent}>
            <p className={styles.peopleHint}>Share the room code or invite link with someone who should join {room.roomName}.</p>
            {(room.archived || room.settings.allowJoining === false) &&
                <p className={styles.peopleHint}>New members cannot join right now.</p>}
            <div className={styles.inviteCodeRow}>
                <span><small>Room code</small><strong>{inviteCode}</strong></span>
                <button type="button" className={styles.outline} onClick={() => copyInvite(inviteCode, 'Room code')}>Copy code</button>
            </div>
            <div className={styles.inviteActions}>
                <button type="button" className={styles.primary} onClick={() => copyInvite(inviteUrl, 'Invite link')}>
                    <RoomIcon name="link" size={17} /> Copy invite link
                </button>
                <button type="button" className={styles.outline} aria-expanded={showQrCode} aria-controls={qrCodeId}
                    onClick={() => setShowQrCode(visible => !visible)}>
                    <RoomIcon name="qr" size={17} /> {showQrCode ? 'Hide QR code' : 'Show QR code'}
                </button>
            </div>
            {copyFeedback && <div className={styles.field}>
                <p role="status">{copyFeedback.message}</p>
                {copyFeedback.value && <input aria-label="Copy invitation" readOnly value={copyFeedback.value}
                    onFocus={event => event.currentTarget.select()} />}
            </div>}
            <figure id={qrCodeId} className={styles.inviteQr} hidden={!showQrCode}>
                {showQrCode && <>
                    {/* The logo's white circle determines which QR modules are covered. */}
                    <QRCodeSVG value={inviteUrl} title="Room invite QR code" size={240} level="H" marginSize={4}
                        imageSettings={{ src: composeQrMark, width: 42, height: 42, excavate: false }} />
                    <figcaption className={styles.peopleHint}>Scan with your phone’s camera to open the invite.</figcaption>
                </>}
            </figure>
        </div>
    </Modal>;
}

export function NewGroup({ onCreate, onClose }) {
    const [name, setName] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    async function submit(event) {
        event.preventDefault();
        if (busy || !name.trim()) return;
        setBusy(true);
        setError('');
        try { await onCreate(name.trim()); }
        catch (err) { setError(err.message); setBusy(false); }
    }
    return <Modal title="New group" busy={busy} onClose={onClose}>
        <form className={styles.dialogForm} onSubmit={submit}>
            <p>Everyone in this room can read the group.</p>
            <label className={styles.field}>Group name
                <input required maxLength={60} placeholder="e.g. Design review" value={name}
                    disabled={busy} onChange={event => setName(event.target.value)} />
            </label>
            {error && <p className={styles.error} role="alert">{error}</p>}
            <button type="submit" className={styles.primary} disabled={busy || !name.trim()}>{busy ? 'Creating…' : 'Create group'}</button>
        </form>
    </Modal>;
}
