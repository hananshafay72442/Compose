import { useEffect, useRef, useState } from 'react';
import Modal from '../../components/Modal';
import { api } from '../../api';
import LibraryIcon from '../library/LibraryIcon';
import { timeZone } from '../events/eventTime';
import { folderTrail } from '../library/libraryFolders';
import DeadlineOptions from '../deadlines/DeadlineOptions';
import styles from './ShareDialog.module.css';

const labels = { library: 'library', announcement: 'announcement', deadline: 'deadline' };
export default function ShareDialog({ room, groups = [], group, initialKind = 'library', source, draft = '', context = {}, onSent, onClose }) {
    const [mode, setMode] = useState(source ? 'ready' : initialKind === 'library' ? 'browse' : 'choice');
    const [chosen, setChosen] = useState(source || null), [target, setTarget] = useState(group?.id || '');
    const [folder, setFolder] = useState(null), [query, setQuery] = useState(''), [search, setSearch] = useState('');
    const [snapshot, setSnapshot] = useState(null), [version, setVersion] = useState(0);
    const [busy, setBusy] = useState(false), [paging, setPaging] = useState(false), [error, setError] = useState('');
    const [values, setValues] = useState({ title: '', announcement: '', description: '', dueAt: '', dueDate: '', dateOnly: false, isEvent: false });
    const [caption, setCaption] = useState(draft);
    const requestId = useRef(null);
    const root = `/room/${encodeURIComponent(room.token)}`;
    const options = new URLSearchParams({ q: search.trim(), status: 'published' });
    if (!search.trim()) options.set('folder', folder || 'root');
    const path = initialKind === 'library' ? `${root}/resources?${options}` : `${root}/share-items?${new URLSearchParams({ kind: initialKind, q: search.trim() })}`;
    const data = snapshot?.path === path ? snapshot.data : null;
    const folders = data?.folders || [];
    const trail = folderTrail(folder, folders);
    const isAdmin = room.role === 'owner' || room.role === 'admin';
    const canSendTo = item => {
        const modes = [room.settings?.messagingMode, item.messagingMode];
        return item.canSend ?? (!room.archived && room.canMessage !== false && !modes.includes('disabled') && (isAdmin || !modes.includes('admins')));
    };
    const canCreate = initialKind !== 'deadline' || (room.effectivePermissions?.create_events ?? (room.settings?.eventCreationMode !== 'admins' || isAdmin));
    useEffect(() => { const timer = setTimeout(() => setSearch(query), 200); return () => clearTimeout(timer); }, [query]);
    useEffect(() => {
        if (mode !== 'browse') return;
        const controller = new AbortController();
        api(path, { signal: controller.signal }).then(result => {
            if (!controller.signal.aborted) { setSnapshot({ path, data: result }); setError(''); }
        }).catch(failure => { if (!controller.signal.aborted) setError(failure.message); });
        return () => controller.abort();
    }, [path, mode, version]);
    function change(name, value) { requestId.current = null; setValues(previous => ({ ...previous, [name]: value })); }
    function choose(item) { requestId.current = null; setChosen(item); setMode('ready'); setError(''); }
    function openFolder(id) { setFolder(id); setQuery(''); setSearch(''); }
    async function next() {
        if (paging || data?.nextOffset == null) return;
        setPaging(true); setError('');
        try {
            const result = await api(`${path}&offset=${data.nextOffset}`);
            const key = initialKind === 'library' ? 'resources' : 'items';
            setSnapshot(previous => previous?.path !== path ? previous : { path, data: { ...result, [key]: [...previous.data[key], ...result[key]] } });
        } catch (failure) { setError(failure.message); } finally { setPaging(false); }
    }
    async function submit(event) {
        event.preventDefault();
        if (busy || !target || (mode !== 'create' && !chosen)) return;
        setBusy(true); setError('');
        try {
            let create;
            if (mode === 'create') {
                create = { kind: initialKind, title: values.title.trim() };
                if (initialKind === 'announcement') create.announcement = values.announcement.trim();
                else {
                    create.description = values.description.trim();
                    create.isEvent = values.isEvent;
                    if (values.dateOnly) {
                        if (!values.dueDate) throw new Error('Choose a due date.');
                        create.dueDate = values.dueDate;
                        create.dueTimezone = timeZone();
                    } else {
                        const date = new Date(values.dueAt);
                        if (!Number.isFinite(date.getTime()) || date <= new Date()) throw new Error('Choose a future due date and time.');
                        create.dueAt = date.toISOString();
                    }
                }
            }
            requestId.current ||= crypto.randomUUID();
            const message = await api(`/rooms/${room.id}/groups/${target}/messages/share`, { method: 'POST', body: {
                clientId: requestId.current, body: caption.trim() || null, ...(create ? { create } : { source: { kind: chosen.kind, id: chosen.id } }),
                replyToId: group ? context.replyToId : null, mentionIds: caption.trim() === draft ? context.mentionIds || [] : [],
            } });
            onSent(message); onClose();
        } catch (failure) { setError(failure.message); setBusy(false); }
    }
    const entries = initialKind === 'library' ? data?.resources || [] : data?.items || [];
    const visibleFolders = folders.filter(item => search.trim() ? item.name.toLowerCase().includes(search.trim().toLowerCase()) : (item.parentId || null) === folder);
    return <Modal title={source ? 'Share to a group' : initialKind === 'library' ? 'Share from library' : `Share ${labels[initialKind]}`} busy={busy} onClose={onClose} focusField={false}>
        <form className={styles.dialog} onSubmit={submit}>
            {group ? <p className={styles.destination}>To <strong>{group.name}</strong></p> : <label>Send to group<select required disabled={busy} value={target} onChange={event => { requestId.current = null; setTarget(Number(event.target.value)); }}><option value="">Choose a group</option>{groups.map(item => <option key={item.id} value={item.id} disabled={!canSendTo(item)}>{item.name}{!canSendTo(item) ? ' · read-only' : ''}</option>)}</select></label>}
            {mode === 'choice' && <div className={styles.choices}><button type="button" disabled={!canCreate} onClick={() => { setMode('create'); setError(''); }}><LibraryIcon name={initialKind} size={24} /><strong>Create new</strong><span>Create it in this room and share it here.</span></button><button type="button" onClick={() => { setMode('browse'); setError(''); }}><LibraryIcon name="link" size={24} /><strong>Share existing</strong><span>Choose an {initialKind === 'announcement' ? 'announcement' : 'existing deadline'} from this room.</span></button>{!canCreate && <p className={styles.hint}>Only room admins can create deadlines in this room.</p>}</div>}
            {mode === 'browse' && <div className={styles.browser}>
                <input type="search" aria-label={`Search ${initialKind === 'library' ? 'library items' : initialKind + 's'}`} placeholder="Search by name…" maxLength={200} value={query} onChange={event => setQuery(event.target.value)} />
                {initialKind === 'library' && <><nav className={styles.breadcrumbs} aria-label="Library folder"><button type="button" onClick={() => openFolder(null)}>Library</button>{trail.map(item => <button key={item.id} type="button" onClick={() => openFolder(item.id)}>› {item.name}</button>)}</nav>{folder && !search.trim() && trail.length > 0 && <button type="button" className={styles.chooseFolder} onClick={() => choose({ kind: 'folder', id: folder, title: trail.at(-1).name })}><LibraryIcon name="folder" />Choose this folder: {trail.at(-1).name}</button>}</>}
                {!data && !error && <p role="status" className={styles.hint}>Loading…</p>}
                <div className={styles.list}>{visibleFolders.map(item => <button type="button" key={`folder-${item.id}`} onClick={() => openFolder(item.id)} aria-label={`Open folder ${item.name}`}><LibraryIcon name="folder" /><span><strong>{item.name}</strong><small>Folder</small></span><LibraryIcon name="chevron" size={14} /></button>)}
                    {entries.map(item => <button type="button" key={item.id} onClick={() => choose(initialKind === 'library' ? { kind: 'resource', id: item.id, title: item.title, resourceKind: item.kind } : item)}><LibraryIcon name={initialKind === 'library' ? item.kind : initialKind} /><span><strong>{item.title}</strong><small>{initialKind === 'library' ? item.kind === 'file' ? item.fileName : item.kind === 'note' ? 'Note' : 'Link' : item.dueAt ? new Date(item.dueAt).toLocaleString() : item.excerpt}</small></span></button>)}
                </div>
                {data && !visibleFolders.length && !entries.length && <p className={styles.hint}>No matching items. {initialKind === 'library' ? 'Try another folder or search.' : 'Create a new one instead.'}</p>}
                {data?.nextOffset != null && <button type="button" disabled={paging} onClick={next}>{paging ? 'Loading…' : 'Load more'}</button>}
                {initialKind !== 'library' && canCreate && <button type="button" onClick={() => { setMode('create'); setError(''); }}>Create new {initialKind}</button>}
            </div>}
            {mode === 'create' && <fieldset disabled={busy} className={styles.fields}>
                <label>Title<input autoFocus required maxLength={150} value={values.title} onChange={event => change('title', event.target.value)} /></label>
                {initialKind === 'announcement' ? <label>Announcement<textarea required rows={4} maxLength={10000} value={values.announcement} onChange={event => change('announcement', event.target.value)} /></label> : <>
                    <DeadlineOptions values={values} onChange={change} disabled={busy} />
                    {values.dateOnly ? <>
                        <label>Date<input type="date" required value={values.dueDate} onChange={event => change('dueDate', event.target.value)} /></label>
                        <p className={styles.hint}>Reminder at 9 AM in {timeZone()}. No specific due time.</p>
                    </> : <>
                        <label>{values.isEvent ? 'Event date and time' : 'Due date and time'}<input type="datetime-local" required value={values.dueAt} onChange={event => change('dueAt', event.target.value)} /></label>
                        <p className={styles.hint}>Times use your device’s time zone.</p>
                    </>}
                    <label>Description<textarea rows={3} maxLength={3000} value={values.description} onChange={event => change('description', event.target.value)} /></label>
                </>}
            </fieldset>}
            {chosen && mode === 'ready' && <div className={styles.chosen}><LibraryIcon name={chosen.kind === 'resource' ? chosen.resourceKind || 'file' : chosen.kind} size={26} /><span><small>{chosen.kind === 'video' ? `Video Workbench · Version ${chosen.version}` : chosen.kind === 'resource' ? 'Library resource' : chosen.kind}</small><strong>{chosen.title}</strong></span>{!source && <button type="button" disabled={busy} onClick={() => { setMode('browse'); setChosen(null); requestId.current = null; }}>Change</button>}</div>}
            {(mode === 'ready' || mode === 'create') && <label>Message <span className={styles.optional}>Optional</span><textarea rows={2} maxLength={2000} disabled={busy} value={caption} onChange={event => { requestId.current = null; setCaption(event.target.value); }} placeholder="Add a message…" /></label>}
            {error && <div className={styles.error} role="alert">{error}{mode === 'browse' && <button type="button" onClick={() => setVersion(value => value + 1)}>Try again</button>}</div>}
            <div className={styles.footer}><button type="button" disabled={busy} onClick={onClose}>Cancel</button>{(mode === 'ready' || mode === 'create') && <button type="submit" disabled={busy || !target} className={styles.primary}>{busy ? 'Sharing…' : mode === 'create' ? 'Create and share' : 'Share to group'}</button>}</div>
        </form>
    </Modal>;
}
