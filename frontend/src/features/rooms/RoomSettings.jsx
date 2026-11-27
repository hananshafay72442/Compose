import RoomPicturePicker from './avatars/RoomPicturePicker';
import { roomTypes, roomType } from './avatars/roomPictures';
import ProfileAvatar from '../account/avatars/ProfileAvatar';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { api } from '../../api';
import { roomRequest } from './workspaceApi';
import RoomAdministration, { MySubmissions } from './RoomAdministration';
import ReasonDialog from './ReasonDialog';
import DeleteRoomDialog from './DeleteRoomDialog';
import LeaveRoomDialog from './LeaveRoomDialog';
import Switch from '../../components/Switch';
import adminStyles from './RoomAdministration.module.css';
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
    const [params] = useSearchParams();
    const [selected, setSelected] = useState(null);
    const sectionParam = params.get('section');
    const selectedTab = selected?.sectionParam === sectionParam ? selected.tab
        : sectionParam === 'submissions' ? 'submissions' : 'general';
    const setTab = tab => setSelected({ tab, sectionParam });
    const [archive, setArchive] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [leaving, setLeaving] = useState(false);
    const [rotate, setRotate] = useState(false);
    const section = selectedTab === 'moderation' && !admin ? 'general' : selectedTab;
    const archiveLabel = room.archived ? 'Restore room' : 'Archive room';
    async function changeArchive(reason) {
        await roomRequest(`/room/${room.token}/administration/archive`, {
            method: 'PUT', body: { archived: !room.archived, reason },
        });
        await onRefresh().catch(() => {});
    }
    return <section className={styles.settings} aria-label="Room settings">
        <header><h2>Room settings</h2>
            <p>Keep conversations organised and decide how your team participates.</p></header>
        <div className={adminStyles.tabs} role="group" aria-label="Room settings sections">
            <button type="button" aria-pressed={section === 'general'} onClick={() => setTab('general')}>General</button>
            {admin && <button type="button" aria-pressed={section === 'moderation'} onClick={() => setTab('moderation')}>Moderation</button>}
            <button type="button" aria-pressed={section === 'submissions'} onClick={() => setTab('submissions')}>My submissions</button>
        </div>
        {section === 'general' && <>
            <RoomNotificationPreference token={room.token} />
            {admin && !room.archived && <div className={styles.settingBlock}>
                <h3>Room invitation</h3>
                <p>Current code <strong>{room.inviteCode || room.token}</strong></p>
                <button type="button" className={styles.outline} onClick={() => setRotate(true)}>Rotate invitation code</button>
            </div>}
            {admin && !room.archived && <RoomAppearance room={room} onRefresh={onRefresh} />}
            {admin && !room.archived && <div className={styles.settingBlock}><h3>University deadlines</h3><p>Connect a university course to share its deadlines with everyone in this room.</p><Link to="/dashboard/university">Manage university connection →</Link></div>}
            {admin && !room.archived ? <RoomPermissions room={room} onRefresh={onRefresh} /> : <div className={styles.settingBlock}>
                <h3>Permissions</h3><p>Room admins manage messaging, file sharing, and groups.</p>
                <p>Messaging: {{ all: 'All members', admins: 'Admins only', disabled: 'Paused' }[room.settings.messagingMode]}</p>
                <p>File sharing: {room.settings.allowUploads ? 'Allowed' : 'Disabled'}</p>
            </div>}
            {admin && !room.archived && group && <GroupPermissions key={group.id} room={room} group={group} onRefresh={onRefresh} />}
            <div className={styles.settingBlock} id="room-settings-members"><h3>Members <span>({members.length})</span></h3>
                <ul className={styles.members}>{members.map(member => <MemberRow key={member.id}
                    room={room} member={member} onRefresh={onRefresh} />)}</ul>
            </div>
            <div className={styles.settingBlock}><h3>Leave room</h3>
                {room.role === 'owner' ? <>
                    <p>You own this room. Transfer ownership to another member before leaving, or delete the room if it is no longer needed.</p>
                    {members.length > 1 && <button type="button" className={styles.outline}
                        onClick={() => document.getElementById('room-settings-members')?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })}>Manage members</button>}
                </> : <>
                    <p>Leave this room and stop its notifications. Your shared messages and files stay available to the team.</p>
                    <button type="button" className={styles.danger} onClick={() => setLeaving(true)}>Leave room</button>
                </>}
            </div>
            {room.role === 'owner' && <div className={styles.settingBlock}><h3>Archive or delete room</h3>
                <p>{room.archived ? 'Restore this room to allow changes and new members again.' : 'Archive to keep the room and its contents available for reading.'}</p>
                <div className={styles.roomActions}>
                    <button type="button" className={styles.outline} onClick={() => setArchive(true)}>{archiveLabel}</button>
                    <button type="button" className={styles.danger} onClick={() => setDeleting(true)}>Delete room</button>
                </div>
            </div>}
        </>}
        {section === 'moderation' && <RoomAdministration room={room} onRefresh={onRefresh} />}
        {section === 'submissions' && <MySubmissions room={room} />}
        {deleting && <DeleteRoomDialog room={room} onClose={() => setDeleting(false)} />}
        {leaving && <LeaveRoomDialog room={room} onClose={() => setLeaving(false)} />}
        {archive && <ReasonDialog title={archiveLabel} detail={room.roomName} confirm={archiveLabel}
            onSubmit={changeArchive} onClose={() => setArchive(false)} />}
        {rotate && !room.archived && <ReasonDialog title="Rotate invitation code" confirm="Rotate code"
            detail="The previous code and invite link will expire. Current members will keep access."
            onSubmit={async reason => {
                await api(`/room/${room.token}/administration/invite`, { method: 'PUT', body: { reason } });
                await onRefresh().catch(() => {});
            }} onClose={() => setRotate(false)} />}
    </section>;
}

function RoomNotificationPreference({ token }) {
    const [muted, setMuted] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const path = `/room/${token}/notification-preferences`;
    useEffect(() => {
        const controller = new AbortController();
        api(path, { signal: controller.signal }).then(result => {
            if (!controller.signal.aborted) setMuted(result.muted);
        }).catch(err => { if (!controller.signal.aborted) setError(err.message); });
        return () => controller.abort();
    }, [path]);
    async function change(event) {
        setBusy(true);
        setError('');
        try {
            const result = await api(path, { method: 'PUT', body: { muted: event.target.checked } });
            setMuted(result.muted);
        } catch (err) { setError(err.message); }
        finally { setBusy(false); }
    }
    return <div className={styles.settingBlock}>
        <label className={styles.toggle}><span><strong>Mute room notifications</strong>
            <small>Hide alerts and pause reminders for this room.</small></span>
            <Switch aria-label="Mute room notifications" checked={muted === true} disabled={muted === null || busy} onChange={change} />
        </label>
        {error && <p role="alert">{error}</p>}
    </div>;
}

function RoomPermissions({ room, onRefresh }) {
    const [draft, setDraft] = useState({});
    const settings = { ...room.settings, ...draft };
    const [busy, setBusy] = useState(false);
    const [status, setStatus] = useState('');
    const root = '/room/' + room.token;
    function update(key, value) { setDraft(previous => ({ ...previous, [key]: value })); setStatus(''); }
    async function save(event) {
        event.preventDefault(); setBusy(true); setStatus('');
        try {
            await roomRequest(root + '/settings', { method: 'PATCH', body: draft });
            await onRefresh().catch(() => {});
            setDraft({});
            setStatus('Room settings saved.');
        } catch (err) { setStatus(err.message); }
        finally { setBusy(false); }
    }
    return <form className={styles.settingBlock} onSubmit={save}>
        <h3>Room permissions</h3>
        <label className={styles.field}>Who can send messages?
            <select value={settings.messagingMode} disabled={busy} onChange={event => update('messagingMode', event.target.value)}>
                <MessagingOptions /></select></label>
        <label className={styles.field}>Who can create deadlines?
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
            ['whiteboardEnabled', 'Enable Whiteboard', 'Enabled by default for project rooms.'],
            ['allowUploads', 'Allow file sharing', 'Members who can message may attach documents and images.'],
            ['requireUploadApproval', 'Review file uploads', 'Files appear in the conversation after a room admin approves them.'],
            ['membersCanCreateGroups', 'Allow members to create groups', 'Admins can always create groups.'],
            ['allowJoining', 'Allow new members to join', 'People with your room token or invite link can join.'],
            ['requireJoinApproval', 'Approve new members', 'Invite links and room codes create a join request for an admin to review.'],
        ].map(([key, title, hint]) => <label className={styles.toggle} key={key}>
            <span><strong>{title}</strong><small>{hint}</small></span><Switch aria-label={title} checked={Boolean(settings[key])}
                disabled={busy} onChange={event => update(key, event.target.checked)} /></label>)}
        <label className={styles.field}>Room file storage limit (MB)
            <input type="number" min={1} max={10240} step={1} placeholder="No room limit"
                value={settings.uploadLimitMb ?? ''} disabled={busy}
                onChange={event => update('uploadLimitMb', event.target.value === '' ? null : event.target.valueAsNumber)} />
        </label>
        <button className={styles.primary} type="submit" disabled={busy || !Object.keys(draft).length}>{busy ? 'Saving…' : 'Save room settings'}</button>
        {status && <p role="status">{status}</p>}
    </form>;
}

export function GroupPermissions({ room, group, onRefresh }) {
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
    const [decision, setDecision] = useState('');
    const editable = !room.archived && room.role === 'owner' && member.role !== 'owner';
    const canRemove = !room.archived && member.id !== room.userId && member.role !== 'owner'
        && (room.role === 'owner' || (room.role === 'admin' && member.role === 'member'));
    async function update(body) {
        setBusy(true); setError('');
        try {
            await roomRequest(`/room/${room.token}/members/${member.id}`, { method: 'PATCH', body });
            await onRefresh();
        } catch (err) { setError(err.message); }
        finally { setBusy(false); }
    }
    async function applyDecision(reason) {
        const root = `/room/${room.token}`;
        if (decision === 'transfer') {
            await roomRequest(root + '/administration/owner', { method: 'PUT', body: { userId: member.id, reason } });
        } else {
            await roomRequest(`${root}/members/${member.id}`, { method: 'DELETE', body: { reason } });
        }
        await onRefresh().catch(() => {});
    }
    const label = decision === 'transfer' ? 'Transfer ownership' : 'Remove member';
    return <li><ProfileAvatar avatar={member.avatar} name={member.name} className={styles.avatar} />
        <div className={styles.memberName}><strong>{member.name}{member.id === room.userId ? ' (you)' : ''}</strong>
            <small>{member.role}{!member.canMessage ? ' · Messaging restricted' : ''}</small></div>
        {editable && <div className={styles.memberControls}>
            <select aria-label={`Role for ${member.name}`} value={member.role} disabled={busy}
                onChange={event => update({ role: event.target.value })}>
                <option value="member">Member</option><option value="admin">Admin</option></select>
            <label>Can message <Switch aria-label={`Allow ${member.name} to message`} checked={member.canMessage} disabled={busy}
                onChange={event => update({ canMessage: event.target.checked })} /></label>
        </div>}
        {(editable || canRemove) && <div className={adminStyles.actions}>
            {editable && <button type="button" className={adminStyles.secondary} onClick={() => setDecision('transfer')}>Transfer ownership</button>}
            {canRemove && <button type="button" className={adminStyles.secondary} onClick={() => setDecision('remove')}>Remove</button>}
        </div>}
        {decision && <ReasonDialog title={label}
            detail={decision === 'transfer' ? `${member.name} will become the owner. You will remain an admin.` : `${member.name} will lose room access until an admin allows a new request.`}
            confirm={label} onSubmit={applyDecision} onClose={() => setDecision('')} />}
        {error && <p className={styles.error} role="alert">{error}</p>}
    </li>;
}

function RoomAppearance({ room, onRefresh }) {
    const [preset, setPreset] = useState(room.preset);
    const [avatar, setAvatar] = useState(room.avatar || null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [saved, setSaved] = useState(false);
    async function save(event) {
        event.preventDefault();
        setBusy(true); setError(''); setSaved(false);
        try {
            await roomRequest(`/room/${room.token}/settings`, { method: 'PATCH', body: { preset, avatar } });
            await onRefresh();
            setSaved(true);
        } catch (err) { setError(err.message); }
        finally { setBusy(false); }
    }
    return <form className={styles.settingBlock} onSubmit={save}>
        <h3>Room appearance</h3>
        <label className={styles.field}>Room type<select value={preset} disabled={busy} onChange={event => { setPreset(event.target.value); setSaved(false); }}>
            {roomTypes.map(type => <option key={type.value} value={type.value}>{type.label}</option>)}
        </select></label>
        <p>{roomType(preset).description}</p>
        <RoomPicturePicker preset={preset} value={avatar} disabled={busy} onChange={value => { setAvatar(value); setSaved(false); }} />
        {error && <p role="alert">{error}</p>}
        {saved && <p role="status">Room appearance saved.</p>}
        <button type="submit" className={styles.primary} disabled={busy}>{busy ? 'Saving…' : 'Save appearance'}</button>
    </form>;
}
