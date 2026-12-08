import { useCallback, useEffect, useState } from 'react';
import { api } from '../../api';
import { Link } from 'react-router';
import ReasonDialog from './ReasonDialog';
import styles from './RoomAdministration.module.css';

const tabs = [['requests', 'Join requests'], ['submissions', 'File submissions'], ['reports', 'Reports'], ['audit', 'Audit log']];
const decisions = {
    approve: 'Approve', reject: 'Reject', allow: 'Allow a new request',
    remove: 'Remove message', dismiss: 'Dismiss report',
};
const activity = {
    'profile.create': 'Created permission profile', 'profile.edit': 'Edited permission profile', 'profile.assign': 'Assigned profile', 'profile.remove': 'Removed profile',
    'permission.override': 'Changed individual permission', 'permission.request': 'Requested permission', 'permission.approved': 'Approved permission', 'permission.rejected': 'Rejected permission', 'permission.cancelled': 'Cancelled permission request',
    'moderation.warning': 'Issued warning', 'moderation.suspend': 'Suspended member', 'moderation.restore': 'Restored member access', 'moderation.expire': 'Suspension expired',
    'access.approve': 'Approved join request', 'access.reject': 'Rejected join request',
    'access.allow': 'Allowed a new join request',
    'member.remove': 'Removed member', 'member.permissions': 'Updated member permissions',
    'room.transfer': 'Transferred ownership', 'room.archive': 'Archived room',
    'room.restore': 'Restored room', 'room.settings': 'Updated room settings',
    'room.invite': 'Rotated room invitation',
    'submission.approve': 'Approved file', 'submission.reject': 'Rejected file',
    'report.remove': 'Removed reported message', 'report.dismiss': 'Dismissed report',
    'message.remove': 'Removed message',
    'announcement.remove': 'Removed announcement', 'pin.remove': 'Removed board pin', 'thread.remove': 'Removed board thread',
};
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const sizeFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });

function formatSize(bytes) {
    if (bytes < 1024) return `${sizeFormat.format(bytes)} B`;
    if (bytes < 1048576) return `${sizeFormat.format(bytes / 1024)} KB`;
    return `${sizeFormat.format(bytes / 1048576)} MB`;
}

function EntryTime({ value }) {
    return <time dateTime={value}>{dateFormat.format(new Date(value))}</time>;
}

function Queue({ items, empty, children }) {
    return items.length ? <ul className={styles.entries}>{items.map(children)}</ul>
        : <p className={styles.empty}>{empty}</p>;
}

function FileDetails({ item }) {
    return <>
        <strong>{item.file.name}</strong>
        <p>{item.author} · {formatSize(item.file.size)}</p>
        {item.caption && <p className={styles.excerpt}>{item.caption}</p>}
    </>;
}

export function MySubmissions({ room }) {
    const [items, setItems] = useState(null);
    const [error, setError] = useState('');
    const path = `/room/${room.token}/submissions`;
    const load = useCallback(signal => api(path, { signal }).then(data => {
        if (!signal?.aborted) { setItems(data.submissions); setError(''); }
    }).catch(err => { if (!signal?.aborted) setError(err.message); }), [path]);

    useEffect(() => {
        const controller = new AbortController();
        load(controller.signal);
        return () => controller.abort();
    }, [load]);

    return <section className={styles.panel} aria-label="My file submissions">
        <div className={styles.heading}><h3>My file submissions</h3>
            <button type="button" className={styles.secondary} onClick={() => load()}>Refresh</button></div>
        {error && <p role="alert" className={styles.error}>{error}</p>}
        {!items && !error && <p role="status">Loading submissions…</p>}
        {items && <Queue items={items} empty="No files have been submitted for review.">{item => <li key={item.id}>
            <div><FileDetails item={item} />
                {item.reason && <p>{item.reason}</p>}
            </div>
            <strong className={styles.status}>{({ published: 'Approved', pending: 'Pending', rejected: 'Rejected' })[item.status]}</strong>
        </li>}</Queue>}
    </section>;
}

export default function RoomAdministration({ room, onRefresh }) {
    const [tab, setTab] = useState('requests');
    const [data, setData] = useState(null);
    const [audit, setAudit] = useState(null);
    const [auditFilters, setAuditFilters] = useState({ member: '', moderator: '', action: '', from: '', to: '' });
    const [appliedFilters, setAppliedFilters] = useState({});
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [dialog, setDialog] = useState(null);
    const root = `/room/${room.token}/administration`;

    const load = useCallback(async (activeTab, signal, cursor) => {
        setBusy(true);
        setError('');
        try {
            if (activeTab === 'audit') {
                const query = new URLSearchParams(Object.entries(appliedFilters).filter(([, value]) => value));
                if (cursor) query.set('before', cursor);
                const result = await api(root + '/audit?' + query, { signal });
                if (!signal?.aborted) setAudit(previous => ({ ...result,
                    entries: cursor ? [...previous.entries, ...result.entries] : result.entries }));
            } else {
                const result = await api(root, { signal });
                if (!signal?.aborted) setData(result);
            }
        } catch (err) {
            if (!signal?.aborted) setError(err.message);
        } finally {
            if (!signal?.aborted) setBusy(false);
        }
    }, [root, appliedFilters]);

    useEffect(() => {
        const controller = new AbortController();
        const frame = requestAnimationFrame(() => load(tab, controller.signal));
        return () => { cancelAnimationFrame(frame); controller.abort(); };
    }, [load, tab]);

    function action(queue, item, decision, subject) {
        return <button key={decision} className={styles.secondary} type="button" disabled={room.archived || busy}
            onClick={() => setDialog({ queue, id: item.id, decision, subject })}>{decisions[decision]}</button>;
    }

    async function save(reason) {
        await api(`${root}/${dialog.queue}/${dialog.id}`, { method: 'PATCH', body: { decision: dialog.decision, reason } });
        await Promise.all([load(tab), onRefresh().catch(() => {})]);
    }

    return <section className={styles.panel} aria-label="Room moderation">
        <div className={styles.heading}>
            <h3>Moderation</h3>
            <Link to="?view=library&review=pending">Review library resources</Link>
            <button type="button" className={styles.secondary} disabled={busy} onClick={() => load(tab)}>Refresh</button>
        </div>
        {data && <p className={styles.storage}>
            Room storage <strong>{formatSize(data.usedBytes)}</strong>
            {room.settings.uploadLimitMb != null && ` of ${room.settings.uploadLimitMb} MB`}
        </p>}
        <div className={styles.tabs} role="group" aria-label="Moderation sections">
            {tabs.map(([value, label]) => <button type="button" key={value} aria-pressed={tab === value}
                onClick={() => setTab(value)}>{label}
                {value !== 'audit' && data?.[value].some(item => !item.status || item.status === 'pending') &&
                    <span>{data[value].filter(item => !item.status || item.status === 'pending').length}</span>}
            </button>)}
        </div>
        {error && <p className={styles.error} role="alert">{error}</p>}
        {busy && (tab === 'audit' ? !audit : !data) && <p role="status">Loading…</p>}
        {tab === 'requests' && data && <Queue items={data.requests} empty="No join requests or restricted members.">{item => <li key={item.id}>
            <div><strong>{item.name}</strong>
                <p>{({ pending: 'Waiting for approval', rejected: 'Request rejected', removed: 'Membership removed' })[item.status]}
                    {' · '}<EntryTime value={item.createdAt} /></p>
                {item.reason && <p className={styles.excerpt}>{item.reason}</p>}
            </div>
            <div className={styles.actions}>{(item.status === 'pending' ? ['approve', 'reject'] : ['allow'])
                .map(decision => action(tab, item, decision, item.name))}</div>
        </li>}</Queue>}
        {tab === 'submissions' && data && <Queue items={data.submissions} empty="No files are waiting for approval.">{item => <li key={item.id}>
            <div><FileDetails item={item} />
                <a href={`/api${root}/submissions/${item.id}/file`} download={item.file.name}>Download for review</a>
            </div>
            <div className={styles.actions}>{['approve', 'reject'].map(decision => action(tab, item, decision, item.file.name))}</div>
        </li>}</Queue>}
        {tab === 'reports' && data && <Queue items={data.reports} empty="No message reports to review.">{item => <li key={item.id}>
            <div><strong>{item.sender} · Message #{item.messageId}</strong>
                <p>Reported by {item.reporter} · <EntryTime value={item.createdAt} /></p>
                <p className={styles.excerpt}>{item.reason}</p>
                <blockquote>{item.removed ? 'Message already removed.' : [item.attachment, item.body].filter(Boolean).join(' · ')}</blockquote>
                {!item.removed && item.attachmentId && <a download={item.attachment}
                    href={`/api/rooms/${room.id}/groups/${item.groupId}/messages/files/${item.attachmentId}`}>Download reported file</a>}
            </div>
            <div className={styles.actions}>{['dismiss', 'remove'].map(decision => action(tab, item, decision, `Message #${item.messageId}`))}</div>
        </li>}</Queue>}
        {tab === 'audit' && <form className={styles.reasonForm} onSubmit={event => { event.preventDefault(); setAudit(null); setAppliedFilters({ ...auditFilters }); }}>
            <div className={styles.actions}>
                <label>Member ID<input type="number" min="1" max="2147483647" value={auditFilters.member} onChange={e => setAuditFilters(p => ({ ...p, member: e.target.value }))} /></label>
                <label>Moderator ID<input type="number" min="1" max="2147483647" value={auditFilters.moderator} onChange={e => setAuditFilters(p => ({ ...p, moderator: e.target.value }))} /></label>
                <label>Action<select value={auditFilters.action} onChange={e => setAuditFilters(p => ({ ...p, action: e.target.value }))}><option value="">All actions</option>{Object.entries(activity).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
                <label>From (UTC)<input type="date" value={auditFilters.from} onChange={e => setAuditFilters(p => ({ ...p, from: e.target.value }))} /></label>
                <label>To (UTC)<input type="date" value={auditFilters.to} onChange={e => setAuditFilters(p => ({ ...p, to: e.target.value }))} /></label>
            </div>
            <div className={styles.actions}><button className={styles.secondary} disabled={busy}>Apply filters</button><button className={styles.secondary} type="button" disabled={busy} onClick={() => { setAuditFilters({ member: '', moderator: '', action: '', from: '', to: '' }); setAppliedFilters({}); setAudit(null); }}>Clear filters</button></div>
        </form>}
        {tab === 'audit' && audit && <>
            <Queue items={audit.entries} empty="No moderation actions recorded.">{item => <li key={item.id}>
                <div><strong>{activity[item.action] || item.action}</strong>
                    <p>{item.actor} · {item.targetType} #{item.targetId}</p><p className={styles.excerpt}>{item.reason}</p>
                </div>
                <EntryTime value={item.createdAt} />
            </li>}</Queue>
            {audit.nextCursor && <button className={styles.secondary} type="button" disabled={busy}
                onClick={() => load('audit', undefined, audit.nextCursor)}>Load earlier actions</button>}
        </>}
        {dialog && <ReasonDialog title={decisions[dialog.decision]} detail={dialog.subject} confirm={decisions[dialog.decision]}
            onSubmit={save} onClose={() => setDialog(null)} />}
    </section>;
}
