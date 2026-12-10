import { QRCodeSVG } from 'qrcode.react';
import { useId, useState } from 'react';
import { Link } from 'react-router';
import { routePaths } from '../../app/routePaths';
import composeQrMark from '../../brand/logo/icons/compose-black.svg?inline';
import Modal from '../../components/Modal';
import { MemberCount, RoomIcon, RoomMark } from './RoomIdentity';
import styles from './RoomWorkspace.module.css';

function matches(name, query) {
    return name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
}

function Search({ label, value, onChange }) {
    return <label data-search-field className={styles.search}><RoomIcon name="search" size={17} />
        <input type="search" aria-label={label} placeholder={label} value={value}
            onChange={event => onChange(event.target.value)} />
    </label>;
}

function formatActivity(value) {
    const date = new Date(value);
    const today = new Date();
    return date.toLocaleString(undefined, date.toDateString() === today.toDateString()
        ? { hour: 'numeric', minute: '2-digit' } : { month: 'short', day: 'numeric' });
}

export default function RoomConversations({ groups, selected, count, userId, groupUrl, onNew, children }) {
    const [search, setSearch] = useState('');
    const visible = groups.filter(group => matches(group.name, search))
        .sort((a, b) => (b.lastMessage?.id ?? 0) - (a.lastMessage?.id ?? 0));
    return <aside className={styles.groups} id="room-sidebar" aria-label="Conversations">
        <div className={styles.groupHeading}>
            <h2>Conversations <span aria-label={`${groups.length} groups`}>{groups.length}</span></h2>
            {onNew && <button type="button" className={styles.addGroup} onClick={onNew} aria-label="New group"
                title="New group"><RoomIcon name="add" /></button>}
        </div>
        <Search label="Search groups" value={search} onChange={setSearch} />
        <nav className={styles.conversationList} aria-label="Choose a group">
            {visible.map(group => {
                const last = group.lastMessage;
                const preview = last ? `${last.senderId === userId ? 'You' : last.senderName}: ${last.text}` : 'No messages yet';
                return <Link key={group.id} to={groupUrl(group.id)} preventScrollReset
                    aria-current={selected === group.id ? 'page' : undefined} className={styles.groupLink}>
                    <RoomMark name={group.name} id={group.id} />
                    <span className={styles.groupText}>
                        <span className={styles.groupName}><strong>{group.name}</strong>
                            {last && <time dateTime={last.createdAt}>{formatActivity(last.createdAt)}</time>}</span>
                        <span className={styles.groupPreview}>{preview}</span>
                        <span className={styles.groupMembers}><RoomIcon name="people" size={14} /><MemberCount count={count} /></span>
                    </span>
                </Link>;
            })}
            {visible.length === 0 && <p className={styles.noGroups}>{search.trim() ? 'No groups match your search.' : 'No conversations yet.'}</p>}
        </nav>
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
