import RoomPicture from './avatars/RoomPicture';
import ProfileAvatar from '../account/avatars/ProfileAvatar';
import { useState } from 'react';
import { Link } from 'react-router';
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

export function RoomPeople({ room, group, members, onClose, onManage, groupSettings }) {
    const [query, setQuery] = useState('');
    const list = members.filter(member => matches(member.name, query));
    const online = members.filter(member => member.online).length;
    const modes = [room.settings.messagingMode, group?.messagingMode];
    const messaging = room.archived ? 'This conversation is read-only.'
        : group?.isGeneral ? 'All room members can send messages here.'
        : modes.includes('disabled') ? 'Messaging is paused.'
        : modes.includes('admins') ? 'Only room admins can post.'
        : 'Members with messaging access can post.';
    return <Modal title={group ? 'Group settings' : 'Room info'} onClose={onClose} focusField={false}>
        <div className={styles.peopleSummary}>
            {group ? <RoomMark name={group.name} id={group.id} /> : <RoomPicture avatar={room.avatar} preset={room.preset} />}
            <div><strong>{group?.name ?? room.roomName}</strong><p><MemberCount count={members.length} /></p></div>
        </div>
        {group && <div className={styles.groupDetails}>
            <p>{messaging}</p>
            <h3>Members <span>{online} online</span></h3>
        </div>}
        {!group && <div className={styles.roomInfo}>
            {room.description?.trim() && room.description.trim().toLowerCase() !== room.roomName.trim().toLowerCase() && <p className={styles.peopleHint}>{room.description}</p>}
            <h3>Members</h3>
        </div>}
        {members.length > 5 && <Search label="Search members" value={query} onChange={setQuery} />}
        <ul className={styles.peopleList}>
            {list.map(member => <li key={member.id}>
                <ProfileAvatar avatar={member.avatar} name={member.name} />
                <span>{member.name}{member.id === room.userId && <small> (you)</small>}
                    {group && <small className={styles.presence} data-online={Boolean(member.online)}>
                        {member.online ? 'Online' : 'Offline'}
                    </small>}
                </span>
                {member.role !== 'member' && <span className={styles.roleBadge}>{member.role}</span>}
            </li>)}
        </ul>
        {list.length === 0 && <p className={styles.peopleHint}>No members match your search.</p>}
        {groupSettings}
        {onManage && <button type="button" className={styles.outline} onClick={onManage}>
            {group ? 'Manage group' : 'Room settings'}
        </button>}
    </Modal>;
}

export function RoomInvite({ room, onClose }) {
    const [copyFeedback, setCopyFeedback] = useState(null);
    const inviteCode = room.inviteCode || room.token;
    const inviteUrl = window.location.origin + '/dashboard/rooms/join?token=' + encodeURIComponent(inviteCode);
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
            <button type="button" className={styles.primary} onClick={() => copyInvite(inviteUrl, 'Invite link')}>
                <RoomIcon name="link" size={17} /> Copy invite link
            </button>
            {copyFeedback && <div className={styles.field}>
                <p role="status">{copyFeedback.message}</p>
                {copyFeedback.value && <input aria-label="Copy invitation" readOnly value={copyFeedback.value}
                    onFocus={event => event.currentTarget.select()} />}
            </div>}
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
