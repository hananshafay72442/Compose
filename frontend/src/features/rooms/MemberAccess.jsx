import { useCallback, useEffect, useState } from 'react';
import { api } from '../../api';
import ReasonDialog from './ReasonDialog';
import styles from './RoomAdministration.module.css';
import './MemberAccess.css';

const labels = {
    upload_files: 'Upload files', share_videos: 'Share videos', whiteboard: 'Edit whiteboards',
    create_groups: 'Create groups', create_events: 'Create events and deadlines',
    restricted_messages: 'Message in restricted groups', review_permissions: 'Review access requests',
    warn_members: 'Issue warnings', suspend_members: 'Suspend or restore members',
};
const capabilityKeys = Object.keys(labels).slice(0, 6);
const sensitive = ['restricted_messages', 'review_permissions', 'warn_members', 'suspend_members'];
const encode = encodeURIComponent;
const tri = value => value === undefined || value === null ? 'inherit' : value ? 'allow' : 'deny';
const valueOf = value => value === 'inherit' ? null : value === 'allow';
const displayTime = value => value ? new Date(value).toLocaleString() : '';
const actionName = value => value.replaceAll('.', ' · ').replaceAll('_', ' ');

function Choice({ name, value, onChange, disabled }) {
    return <label className="access-choice">{name}
        <select value={tri(value)} onChange={e => onChange(valueOf(e.target.value))} disabled={disabled}>
            <option value="inherit">Inherited</option><option value="allow">Allowed</option><option value="deny">Denied</option>
        </select>
    </label>;
}

function ProfileEditor({ profiles, save, disabled }) {
    const [selected, setSelected] = useState('');
    const [draft, setDraft] = useState({ name: '', description: '', capabilities: {} });
    function choose(key) {
        setSelected(key);
        setDraft(key ? { ...profiles[key], capabilities: { ...profiles[key].capabilities } } : { name: '', description: '', capabilities: {} });
    }
    function setCapability(key, value) {
        setDraft(previous => {
            const capabilities = { ...previous.capabilities };
            if (value === null) delete capabilities[key];
            else capabilities[key] = value;
            return { ...previous, capabilities };
        });
    }
    return <form className="access-form" onSubmit={async event => {
        event.preventDefault();
        if (await save('/profiles' + (selected ? '/' + encode(selected) : ''), selected ? 'PATCH' : 'POST', draft)) choose('');
    }}>
        <label>Profile<select value={selected} onChange={e => choose(e.target.value)} disabled={disabled}>
            <option value="">Create a profile</option>{Object.entries(profiles).map(([key, profile]) => <option key={key} value={key}>{profile.name}</option>)}
        </select></label>
        <label>Name<input required maxLength={60} value={draft.name} onChange={e => setDraft(p => ({ ...p, name: e.target.value }))} disabled={disabled} /></label>
        <label>Description<textarea maxLength={200} value={draft.description} onChange={e => setDraft(p => ({ ...p, description: e.target.value }))} disabled={disabled} /></label>
        <div className="access-grid">{Object.entries(labels).map(([key, name]) => <Choice key={key} name={name} value={draft.capabilities[key]} onChange={value => setCapability(key, value)} disabled={disabled} />)}</div>
        <p>Moderation grants never change a member's role or grant owner-only actions.</p>
        <button className={styles.primary} disabled={disabled || !draft.name.trim()} type="submit">{selected ? 'Save profile' : 'Create profile'}</button>
    </form>;
}

function History({ root, userId }) {
    const [data, setData] = useState(null), [error, setError] = useState('');
    async function load() {
        try { setData(await api(root + '/members/' + userId + '/history')); setError(''); }
        catch (err) { setError(err.message); }
    }
    return <details onToggle={event => { if (event.currentTarget.open) load(); }}>
        <summary>Moderation history</summary>
        {error && <p role="alert">{error}</p>}
        {data && (data.entries.length ? <ul className="access-history">{data.entries.map(entry => <li key={entry.id}>
            <strong>{actionName(entry.action)}</strong> · {displayTime(entry.createdAt)} · {entry.actorId ? 'Actor #' + entry.actorId : 'System'}
            <p>{entry.reason}</p>
        </li>)}</ul> : <p>No actions recorded.</p>)}
    </details>;
}

export default function MemberAccess({ room, onRefresh }) {
    const root = '/room/' + encode(room.token) + '/permissions';
    const [data, setData] = useState(null), [error, setError] = useState(''), [busy, setBusy] = useState(false);
    const [tab, setTab] = useState('self'), [reason, setReason] = useState(''), [capability, setCapability] = useState('');
    const [dialog, setDialog] = useState(null), [minutes, setMinutes] = useState(60), [query, setQuery] = useState('');
    const load = useCallback(async signal => {
        try {
            const result = await api(root, { signal });
            if (!signal?.aborted) { setData(result); setError(''); }
        } catch (err) { if (!signal?.aborted) setError(err.message); }
    }, [root]);
    useEffect(() => {
        const controller = new AbortController();
        load(controller.signal);
        return () => controller.abort();
    }, [load, room.suspended]);
    async function save(path, method, body) {
        setBusy(true); setError('');
        try {
            await api(root + path, { method, body });
            await load();
            await onRefresh?.().catch(() => {});
            return true;
        } catch (err) { setError(err.message); return false; }
        finally { setBusy(false); }
    }
    if (!data) return <section className={styles.panel}><h3>Member access</h3>{error ? <p role="alert">{error}</p> : <p role="status">Loading permissions…</p>}<button className={styles.secondary} onClick={() => load()}>Refresh</button></section>;
    const disabled = busy || room.archived || data.self.suspended;
    const requests = data.requests;
    const pending = new Set(requests.filter(row => row.userId === room.userId && row.status === 'pending').map(row => row.capability));
    const available = capabilityKeys.filter(key => !data.self.effective[key] && !pending.has(key));
    const tabs = [['self', 'My access'], ...(data.members.length ? [['members', 'Members']] : []),
        ...(data.canEditProfiles ? [['profiles', 'Permission profiles']] : []), ['requests', 'Permission requests']];
    const section = tabs.some(([key]) => key === tab) ? tab : 'self';
    return <section className={styles.panel} aria-label="Member access and moderation">
        <div className={styles.heading}><h3>Member access</h3><button type="button" className={styles.secondary} disabled={busy} onClick={() => load()}>Refresh</button></div>
        <div className={styles.tabs} role="group" aria-label="Access sections">{tabs.map(([key, label]) => <button key={key} type="button" aria-pressed={section === key} onClick={() => setTab(key)}>{label}</button>)}</div>
        {error && <p role="alert" className={styles.error}>{error}</p>}
        {section === 'self' && <>
            {data.self.suspended && <p role="status">Suspended until {displayTime(data.self.suspendedUntil)}. {data.self.suspensionReason}</p>}
            <ul className="access-status">{capabilityKeys.map(key => <li key={key}>{labels[key]} <strong>{data.self.effective[key] ? 'Allowed' : 'Restricted'}</strong></li>)}</ul>
            <p>General chat remains available unless you are suspended or the room is archived. Group-specific restrictions may also apply.</p>
            {!!available.length && !data.self.suspended && <form className="access-form" onSubmit={async event => {
                event.preventDefault();
                if (await save('/requests', 'POST', { capability, reason })) { setCapability(''); setReason(''); setTab('requests'); }
            }}>
                <label>Request access<select required value={capability} onChange={e => setCapability(e.target.value)} disabled={disabled}>
                    <option value="">Choose a restricted capability</option>{available.map(key => <option key={key} value={key}>{labels[key]}</option>)}
                </select></label>
                <label>Reason (optional)<textarea value={reason} onChange={e => setReason(e.target.value)} maxLength={500} disabled={disabled} /></label>
                <button className={styles.primary} disabled={disabled || !available.includes(capability)}>Request access</button>
            </form>}
            <History root={root} userId={room.userId} />
        </>}
        {section === 'members' && <>
            <label>Find member<input className="access-search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search by name" /></label>
            {data.members.filter(member => member.name.toLowerCase().includes(query.toLowerCase())).map(member => {
                const canAssign = member.canManage && (room.role === 'owner' || !sensitive.some(key => key in (data.profiles[member.profile]?.capabilities || {})));
                return <article className="access-member" key={member.userId}>
                    <div className={styles.heading}><strong>{member.name} · {member.role}</strong>{member.suspended && <span>Suspended until {displayTime(member.suspendedUntil)}</span>}</div>
                    <p>Profile: {member.profileName || 'Inherited'}</p>
                    {!!requests.filter(row => row.userId === member.userId && row.status === 'pending').length && <p>Pending requests: {requests.filter(row => row.userId === member.userId && row.status === 'pending').map(row => labels[row.capability]).join(', ')}</p>}
                    {canAssign && <label>Assign profile<select disabled={disabled} value={member.profile || ''} onChange={e => save('/members/' + member.userId, 'PATCH', { profile: e.target.value || null })}>
                        <option value="">Inherited</option>{Object.entries(data.profiles).filter(([, profile]) => room.role === 'owner' || !sensitive.some(key => key in profile.capabilities)).map(([key, profile]) => <option key={key} value={key}>{profile.name}</option>)}
                    </select></label>}
                    <div className="access-grid">{capabilityKeys.map(key => <div key={key}>
                        {member.canManage && (key !== 'restricted_messages' || room.role === 'owner') ?
                            <Choice name={labels[key]} value={member.overrides[key]} disabled={disabled} onChange={value => save('/members/' + member.userId, 'PATCH', { overrides: { [key]: value } })} /> : <span>{labels[key]} · {tri(member.overrides[key])}</span>}
                        <small>Effective: {member.effective[key] ? 'Allowed' : 'Restricted'}</small>
                    </div>)}</div>
                    <div className={styles.actions}>
                        {member.canWarn && <button className={styles.secondary} disabled={disabled} onClick={() => setDialog({ member, action: 'warn', title: 'Issue warning' })}>Warn</button>}
                        {member.canSuspend && <button className={styles.secondary} disabled={disabled} onClick={() => setDialog({ member, action: member.suspended ? 'restore' : 'suspend', title: member.suspended ? 'Restore access' : 'Suspend member' })}>{member.suspended ? 'Restore access' : 'Suspend'}</button>}
                    </div>
                    <History root={root} userId={member.userId} />
                </article>;
            })}
        </>}
        {section === 'profiles' && <ProfileEditor profiles={data.profiles} save={save} disabled={disabled} />}
        {section === 'requests' && (requests.length ? <ul className={styles.entries}>{requests.map(row => <li key={row.id}>
            <div><strong>{labels[row.capability]} · {row.status}</strong><p>{row.name} · {displayTime(row.createdAt)}</p>{row.reason && <p>{row.reason}</p>}{row.decisionReason && <p>Decision: {row.decisionReason}</p>}</div>
            {row.status === 'pending' && <div className={styles.actions}>
                {row.canReview && ['approve', 'reject'].map(decision => <button key={decision} type="button" disabled={disabled} className={styles.secondary}
                    onClick={() => setDialog({ row, decision, title: decision === 'approve' ? 'Approve request' : 'Reject request' })}>{decision === 'approve' ? 'Approve' : 'Reject'}</button>)}
                {row.userId === room.userId && <button type="button" disabled={busy || room.archived} className={styles.secondary} onClick={() => save('/requests/' + row.id, 'PATCH', { decision: 'cancel' })}>Cancel</button>}
            </div>}
        </li>)}</ul> : <p>No permission requests.</p>)}
        {dialog && <ReasonDialog title={dialog.title} detail={dialog.member ? dialog.member.name : labels[dialog.row.capability]}
            confirm={dialog.title} onClose={() => setDialog(null)} onSubmit={async text => {
                const ok = dialog.member ? await save('/members/' + dialog.member.userId + '/moderate', 'POST', { action: dialog.action, reason: text, minutes })
                    : await save('/requests/' + dialog.row.id, 'PATCH', { decision: dialog.decision, reason: text });
                if (!ok) throw new Error('The action could not be completed. Check room access and try again.');
            }}>
            {dialog.action === 'suspend' && <label>Suspension duration (minutes)<input required type="number" min={1} max={43200} step={1} value={minutes} onChange={e => setMinutes(Number(e.target.value))} /></label>}
        </ReasonDialog>}
    </section>;
}
