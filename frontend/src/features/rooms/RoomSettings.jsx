import { useState } from 'react';
import { roomRequest } from './workspaceApi';
import styles from './RoomWorkspace.module.css';

function MessagingOptions({ inherit = false }) {
    return <>
        {inherit && <option value="inherit">Use room permissions</option>}
        <option value="all">All members</option>
        <option value="admins">Admins only</option>
        <option value="disabled">Messaging paused</option>
    </>;
}

export default function RoomSettings({ room, group, members, onRefresh }) {
    const admin = room.role === 'owner' || room.role === 'admin';
    return <section className={styles.settings} aria-label="Room settings">
        <header><p className={styles.eyebrow}>Workspace preferences</p><h2>Room settings</h2>
            <p>Keep conversations organised and decide how your team participates.</p></header>
        {admin ? <RoomPermissions room={room} onRefresh={onRefresh} /> : <div className={styles.settingBlock}>
            <h3>Permissions</h3><p>Room admins manage messaging, file sharing, and groups.</p>
            <p>Messaging: {{ all: 'All members', admins: 'Admins only', disabled: 'Paused' }[room.settings.messagingMode]}</p>
            <p>File sharing: {room.settings.allowUploads ? 'Allowed' : 'Disabled'}</p>
        </div>}
        {admin && group && <GroupPermissions key={group.id} room={room} group={group} onRefresh={onRefresh} />}
        <div className={styles.settingBlock}><h3>Members <span>({members.length})</span></h3>
            <p>The owner can appoint admins and manage each member’s messaging access.</p>
            <ul className={styles.members}>{members.map(member => <MemberRow key={member.id}
                room={room} member={member} onRefresh={onRefresh} />)}</ul>
        </div>
    </section>;
}

function RoomPermissions({ room, onRefresh }) {
    const [settings, setSettings] = useState(room.settings);
    const [busy, setBusy] = useState(false);
    const [status, setStatus] = useState('');
    const root = '/room/' + room.token;
    function update(key, value) { setSettings(previous => ({ ...previous, [key]: value })); setStatus(''); }
    async function save(event) {
        event.preventDefault(); setBusy(true); setStatus('');
        try {
            await roomRequest(root + '/settings', { method: 'PATCH', body: settings });
            await onRefresh(); setStatus('Room settings saved.');
        } catch (err) { setStatus(err.message); }
        finally { setBusy(false); }
    }
    return <form className={styles.settingBlock} onSubmit={save}>
        <h3>Room permissions</h3>
        <label className={styles.field}>Who can send messages?
            <select value={settings.messagingMode} disabled={busy} onChange={event => update('messagingMode', event.target.value)}>
                <MessagingOptions /></select></label>
        <label className={styles.field}>Who can create events?
            <select value={settings.eventCreationMode || 'all'} disabled={busy} onChange={event => update('eventCreationMode', event.target.value)}>
                <option value="all">All members</option><option value="admins">Admins only</option>
            </select></label>
        <label className={styles.field}>Who can share videos?
            <select value={settings.videoSharingMode} disabled={busy} onChange={event => update('videoSharingMode', event.target.value)}>
                <option value="all">All members</option><option value="admins">Admins only</option><option value="disabled">Sharing paused</option>
            </select></label>
        <label className={styles.field}>Who can annotate the whiteboard?
            <select value={settings.whiteboardMode} disabled={busy} onChange={event => update('whiteboardMode', event.target.value)}>
                <option value="all">All members</option><option value="admins">Admins only</option><option value="disabled">View only</option>
            </select></label>
        {[
            ['whiteboardEnabled', 'Enable Insight Board', 'Enabled by default for project rooms. Opens first when enabled.'],
            ['allowUploads', 'Allow file sharing', 'Members who can message may attach documents and images.'],
            ['membersCanCreateGroups', 'Allow members to create groups', 'Admins can always create groups.'],
            ['allowJoining', 'Allow new members to join', 'People with your room token or invite link can join.'],
        ].map(([key, title, hint]) => <label className={styles.toggle} key={key}>
            <span><strong>{title}</strong><small>{hint}</small></span><input type="checkbox" checked={settings[key]}
                disabled={busy} onChange={event => update(key, event.target.checked)} /></label>)}
        <button className={styles.primary} type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save room settings'}</button>
        {status && <p role="status">{status}</p>}
    </form>;
}

function GroupPermissions({ room, group, onRefresh }) {
    const [name, setName] = useState(group.name);
    const [mode, setMode] = useState(group.messagingMode);
    const [busy, setBusy] = useState(false);
    const [status, setStatus] = useState('');
    async function save(event) {
        event.preventDefault(); setBusy(true); setStatus('');
        try {
            await roomRequest(`/room/${room.token}/groups/${group.id}`, {
                method: 'PATCH', body: { name, messagingMode: mode },
            });
            await onRefresh(); setStatus('Group settings saved.');
        } catch (err) { setStatus(err.message); }
        finally { setBusy(false); }
    }
    return <form className={styles.settingBlock} onSubmit={save}>
        <h3>Group settings · {group.name}</h3>
        <label className={styles.field}>Group name<input required maxLength={60} value={name}
            disabled={busy} onChange={event => setName(event.target.value)} /></label>
        <label className={styles.field}>Who can message in this group?
            <select value={mode} disabled={busy} onChange={event => setMode(event.target.value)}><MessagingOptions inherit /></select></label>
        <p>Group permissions can restrict messaging further. Room permissions always apply.</p>
        <button className={styles.primary} type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save group settings'}</button>
        {status && <p role="status">{status}</p>}
    </form>;
}

function MemberRow({ room, member, onRefresh }) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const editable = room.role === 'owner' && member.role !== 'owner';
    async function update(body) {
        setBusy(true); setError('');
        try {
            await roomRequest(`/room/${room.token}/members/${member.id}`, { method: 'PATCH', body });
            await onRefresh();
        } catch (err) { setError(err.message); }
        finally { setBusy(false); }
    }
    return <li><span className={styles.avatar} aria-hidden="true">{member.name.slice(0, 1).toUpperCase()}</span>
        <div className={styles.memberName}><strong>{member.name}{member.id === room.userId ? ' (you)' : ''}</strong>
            <small>{member.role}{!member.canMessage ? ' · Messaging restricted' : ''}</small></div>
        {editable && <div className={styles.memberControls}>
            <select aria-label={`Role for ${member.name}`} value={member.role} disabled={busy}
                onChange={event => update({ role: event.target.value })}>
                <option value="member">Member</option><option value="admin">Admin</option></select>
            <label><input type="checkbox" checked={member.canMessage} disabled={busy}
                onChange={event => update({ canMessage: event.target.checked })} /> Can message</label>
        </div>}
        {error && <p className={styles.error} role="alert">{error}</p>}
    </li>;
}
