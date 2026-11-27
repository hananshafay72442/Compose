import { useEffect, useId, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { api } from '../../api';
import LibraryIcon, { FolderPicture } from './LibraryIcon';
import { FolderEditor, ResourceEditor, ResourceReview } from './LibraryDialogs';
import { folderLocation, folderTrail } from './libraryFolders';
import useLibraryResources from './useLibraryResources';
import styles from './ResourceLibrary.module.css';

const blank = { title: '', description: '', kind: 'note', content: '', folderId: '', tags: '', version: '1', source: null };
const statusLabels = { published: 'Published', pending: 'Awaiting approval', rejected: 'Rejected' };
const globalFilters = { saved: 'Bookmarked resources', pending: 'Submissions awaiting approval', rejected: 'Rejected submissions' };
const kindLabels = { file: 'File', note: 'Note', link: 'Link' };
const countLabel = (number, word) => `${number} ${word}${number === 1 ? '' : 's'}`;
function fileSize(size) {
    return size >= 1024 * 1024 ? `${(size / (1024 * 1024)).toFixed(1)} MB` : size >= 1024 ? `${Math.ceil(size / 1024)} KB` : `${size} B`;
}

export default function ResourceLibrary({ room, revision }) {
    const [params, setParams] = useSearchParams();
    const focus = Number(params.get('resource'));
    const [focused, setFocused] = useState(null);
    const [query, setQuery] = useState(''), [search, setSearch] = useState('');
    const [filter, setFilter] = useState(params.get('review') === 'pending' ? 'pending' : 'all');
    const [kind, setKind] = useState('all'), [sort, setSort] = useState('newest');
    const [editor, setEditor] = useState(null), [folderEditor, setFolderEditor] = useState(null), [review, setReview] = useState(null);
    const [busy, setBusy] = useState(false), [error, setError] = useState(''), [refresh, setRefresh] = useState(0);
    const [selected, setSelected] = useState(null);
    const folderHintId = useId();
    const root = `/room/${encodeURIComponent(room.token)}`;
    const linkedResource = focused?.id === focus ? focused : null;
    const folderId = params.has('folder') ? Number(params.get('folder')) || null : linkedResource?.folderId || null;
    const searching = Boolean(search.trim());
    const globalView = searching || Boolean(globalFilters[filter]);
    const options = new URLSearchParams({ q: search.trim(), kind, status: filter, sort });
    if (!globalView) options.set('folder', folderId || 'root');
    const { data, folders, error: loadError, loadMore, more } = useLibraryResources(`${root}/resources?${options}`, `${revision || 0}:${refresh}`);
    const trail = folderTrail(folderId, folders);
    const currentFolder = trail.at(-1);
    const visibleFolders = globalFilters[filter] ? [] : folders.filter(folder => searching
        ? `${folderLocation(folder.id, folders)} ${folder.description}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())
        : (folder.parentId || null) === folderId);
    const resources = data?.resources || [];
    const rows = linkedResource && !searching && kind === 'all' && filter === 'all' && linkedResource.folderId === folderId && !resources.some(row => row.id === linkedResource.id)
        ? [linkedResource, ...resources] : resources;
    const message = error || loadError;
    const missingFolder = data && folderId && !currentFolder;

    useEffect(() => {
        const timer = setTimeout(() => setSearch(query), 250);
        return () => clearTimeout(timer);
    }, [query]);
    useEffect(() => {
        if (!focus) return;
        const controller = new AbortController();
        api(`${root}/resources/${focus}`, { signal: controller.signal }).then(resource => {
            if (!controller.signal.aborted) setFocused(resource);
        }).catch(failure => { if (!controller.signal.aborted) setError(failure.message); });
        return () => controller.abort();
    }, [root, focus, revision, refresh]);
    useEffect(() => {
        if (!focus || !data) return;
        document.getElementById(`library-resource-${focus}`)?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }, [focus, data]);

    function clearFocus() {
        if (!params.has('resource')) return;
        setParams(previous => {
            const next = new URLSearchParams(previous);
            next.delete('resource');
            // Keep the linked resource's location after the user starts browsing.
            if (folderId) next.set('folder', folderId);
            return next;
        }, { replace: true, preventScrollReset: true });
    }
    function openFolder(id) {
        setQuery(''); setSearch(''); setSelected(null); setError('');
        if (globalFilters[filter]) setFilter('all');
        setParams(previous => {
            const next = new URLSearchParams(previous);
            next.delete('resource');
            next.delete('review');
            if (id) next.set('folder', id); else next.delete('folder');
            return next;
        }, { preventScrollReset: true });
    }
    function startFolder() { setError(''); setFolderEditor({ name: '', description: '', parentId: folderId }); }
    function startResource() { setError(''); setEditor({ ...blank, folderId: folderId || '' }); }
    async function perform(action) {
        if (busy) return;
        setBusy(true); setError('');
        try {
            await action(); setEditor(null); setFolderEditor(null); setReview(null); setRefresh(value => value + 1);
        } catch (failure) { setError(failure.message); }
        finally { setBusy(false); }
    }
    function saveResource(event) {
        event.preventDefault();
        perform(async () => {
            const fields = { title: editor.title, description: editor.description, kind: editor.kind, content: editor.content, version: editor.version,
                folderId: editor.folderId ? Number(editor.folderId) : null, tags: editor.tags.split(',').map(tag => tag.trim()).filter(Boolean),
                source: editor.source ? { kind: editor.source.kind, id: editor.source.id } : null };
            let body = fields;
            if (!editor.id && editor.kind === 'file') { body = new FormData(); body.append('metadata', JSON.stringify(fields)); body.append('file', editor.file); }
            await api(`${root}/resources${editor.id ? '/' + editor.id : ''}`, { method: editor.id ? 'PATCH' : 'POST', body });
        });
    }
    function closeEditor() { setEditor(null); setFolderEditor(null); setReview(null); setError(''); }
    function folderClick(event, folder) {
        if (event.detail === 0 || event.nativeEvent.pointerType === 'touch' || window.matchMedia('(pointer: coarse)').matches) openFolder(folder.id);
        else setSelected(folder.id);
    }
    const filtered = searching || kind !== 'all' || filter !== 'all';
    function resetFilters() { clearFocus(); setQuery(''); setSearch(''); setKind('all'); setFilter('all'); }

    return <section className={styles.library} aria-label="Resource Library">
        <header className={styles.header}>
            <div><h1>Resource Library</h1><p>Find and share files, links and notes.</p></div>
            {!room.archived && <div className={styles.headerActions}>
                <button type="button" onClick={startFolder}><LibraryIcon name="folderAdd" />New folder</button>
                <button type="button" className={styles.primary} onClick={startResource}><LibraryIcon name="resourceAdd" />Add resource</button>
            </div>}
        </header>
        <div className={styles.toolbar}>
            <div data-search-field className={styles.search}><LibraryIcon name="search" /><input type="search" aria-label="Search library" maxLength={200} value={query} onChange={event => { clearFocus(); setQuery(event.target.value); }} placeholder="Search files, notes, links or tags…" />
                {query && <button type="button" aria-label="Clear search" onClick={() => { setQuery(''); setSearch(''); }}><LibraryIcon name="close" size={16} /></button>}
            </div>
            <label>Type<select value={kind} onChange={event => { clearFocus(); setKind(event.target.value); }}><option value="all">All types</option><option value="file">Files</option><option value="link">Links</option><option value="note">Notes</option></select></label>
            <label>Show<select value={filter} onChange={event => { clearFocus(); setFilter(event.target.value); }}><option value="all">All resources</option><option value="saved">Bookmarked</option><option value="published">Published</option><option value="pending">Awaiting approval</option><option value="rejected">Rejected</option></select></label>
        </div>
        <div className={styles.locationBar}>
            <nav className={styles.breadcrumbs} aria-label="Folder location">
                <button type="button" onClick={() => openFolder(null)} aria-current={!folderId ? 'page' : undefined}>Library</button>
                {trail.map((folder, index) => <span key={folder.id}><LibraryIcon name="chevron" size={12} /><button type="button" title={folder.name} aria-current={index === trail.length - 1 ? 'page' : undefined} onClick={() => openFolder(folder.id)}>{folder.name}</button></span>)}
            </nav>
            {folderId && <button type="button" className={styles.upButton} onClick={() => openFolder(currentFolder?.parentId || null)}><LibraryIcon name="up" size={16} />Up one level</button>}
        </div>
        {currentFolder?.description && !searching && <p className={styles.folderDescription}>{currentFolder.description}</p>}
        {globalView && <p className={styles.searchScope}>{searching ? 'Searching across every folder in this room.' : `${globalFilters[filter]} across all folders.`}</p>}
        {message && !editor && !folderEditor && !review && <div role="alert" className={styles.error}>{message}<button type="button" onClick={() => { setError(''); setRefresh(value => value + 1); }}>Try again</button></div>}
        {missingFolder && <div className={styles.empty}><LibraryIcon name="folder" size={32} /><h2>Folder no longer available</h2><button type="button" onClick={() => openFolder(null)}>Back to library</button></div>}
        {!missingFolder && visibleFolders.length > 0 && <section className={styles.folderWell} aria-labelledby={`${folderHintId}-title`}>
            <div className={styles.sectionHeading}><h2 id={`${folderHintId}-title`}>Folders <span>{visibleFolders.length}</span></h2><p id={folderHintId}><span className={styles.desktopHint}>Double-click to open</span><span className={styles.touchHint}>Tap to open</span></p></div>
            <div className={styles.folderGrid}>{visibleFolders.map(folder => {
                const children = folders.filter(item => item.parentId === folder.id).length;
                return <button key={folder.id} type="button" className={styles.folderCard} data-selected={selected === folder.id} aria-label={`Open folder ${folder.name}`} aria-describedby={folderHintId}
                    onClick={event => folderClick(event, folder)} onDoubleClick={() => openFolder(folder.id)}>
                    <span className={styles.folderCardTop}><FolderPicture /><LibraryIcon name="chevron" size={14} /></span>
                    <strong>{folder.name}</strong>
                    <span className={styles.folderCount}>{children > 0 && <>{countLabel(children, 'folder')}<span aria-hidden="true"> · </span></>}{countLabel(folder.resourceCount || 0, 'resource')}</span>
                    {searching && <span className={styles.folderPath} title={folderLocation(folder.parentId, folders)}>{folderLocation(folder.parentId, folders)}</span>}
                </button>;
            })}</div>
        </section>}
        {!missingFolder && <section className={styles.resources} aria-labelledby={`${folderHintId}-resources`}>
            <div className={styles.sectionHeading}><h2 id={`${folderHintId}-resources`}>{searching ? 'Search results' : filter === 'saved' ? 'Bookmarks' : filter === 'pending' ? 'Awaiting approval' : filter === 'rejected' ? 'Rejected' : 'Resources'}{data && <span>{data.total}</span>}</h2>
                <label className={styles.sort}>Sort by<select aria-label="Sort resources" value={sort} onChange={event => setSort(event.target.value)}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="name">Name A–Z</option></select></label>
            </div>
            {!data && !loadError && <div className={styles.loading} role="status"><span />Loading resources…</div>}
            {data && rows.length === 0 && <div className={styles.empty}>
                <LibraryIcon name={filtered ? 'search' : 'folder'} size={32} />
                <h2>{filtered ? 'No matching resources' : 'No resources here yet'}</h2>
                <p>{filtered ? 'Try another name or tag, or change your filters.' : visibleFolders.length ? 'Open a folder above, or add something here.' : 'Add a file, link or note, or create a folder to organize your work.'}</p>
                {filtered ? <button type="button" onClick={resetFilters}>Clear filters</button> : !room.archived && <button type="button" onClick={startResource}><LibraryIcon name="resourceAdd" />Add a resource</button>}
            </div>}
            <div className={styles.resourceList}>{rows.map(resource => <article key={resource.id} id={`library-resource-${resource.id}`} data-highlighted={resource.id === focus} className={styles.resourceCard}>
                <div className={styles.resourceHead}><span className={styles.resourceIcon} data-kind={resource.kind}><LibraryIcon name={resource.kind} size={23} /></span><div className={styles.resourceTitle}>
                    <div className={styles.resourceMeta}><span>{resource.kind === 'file' ? resource.fileName?.split('.').at(-1)?.toUpperCase() || 'File' : kindLabels[resource.kind]}</span>{resource.kind === 'file' && <span>{fileSize(resource.size)}</span>}<span>Version {resource.version}</span>{resource.pinned && <span><LibraryIcon name="pin" size={12} />Pinned</span>}{resource.status !== 'published' && <span className={styles.status} data-status={resource.status}>{statusLabels[resource.status]}</span>}</div>
                    <h3>{resource.title}</h3><p>{resource.author} <span aria-hidden="true">·</span> <time dateTime={resource.createdAt}>{new Date(resource.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</time></p>
                </div>
                {resource.status === 'published' && <button type="button" className={styles.bookmark} disabled={busy} aria-label={`${resource.bookmarked ? 'Remove bookmark from' : 'Bookmark'} ${resource.title}`} aria-pressed={resource.bookmarked}
                    onClick={() => perform(() => api(`${root}/resources/${resource.id}/bookmark`, { method: 'PUT', body: { bookmarked: !resource.bookmarked } }))}><LibraryIcon name="bookmark" /></button>}
                </div>
                {globalView && <button type="button" className={styles.resourceLocation} title={folderLocation(resource.folderId, folders)} onClick={() => openFolder(resource.folderId)}><LibraryIcon name="folder" size={14} />{folderLocation(resource.folderId, folders)}</button>}
                {resource.description && <p className={styles.description}>{resource.description}</p>}
                {resource.tags.length > 0 && <div className={styles.tags}>{resource.tags.map(tag => <button key={tag} type="button" onClick={() => { clearFocus(); setQuery(tag); setSearch(tag); }}>{tag}</button>)}</div>}
                {resource.kind === 'note' && <details className={styles.note}><summary>Read note</summary><p>{resource.content}</p></details>}
                {resource.source && <Link className={styles.source} to={resource.source.url}>Related: {resource.source.title}</Link>}
                {resource.reason && <p className={styles.reviewReason}>Review: {resource.reason}</p>}
                <div className={styles.resourceFooter}><div className={styles.resourceLinks}>
                    {resource.kind === 'link' && <a href={resource.content} target="_blank" rel="noreferrer"><LibraryIcon name="external" size={15} />Open link</a>}
                    {resource.downloadUrl && <a href={resource.downloadUrl}><LibraryIcon name="download" size={16} />Download<span className={styles.fileName} title={resource.fileName}>{resource.fileName}</span></a>}
                </div><div className={styles.resourceActions}>
                    {resource.canEdit && <><button type="button" disabled={busy} onClick={() => { setError(''); setEditor({ ...resource, folderId: resource.folderId || '', tags: resource.tags.join(', ') }); }}>Edit</button><button type="button" disabled={busy} onClick={() => { if (window.confirm('Remove this resource?')) perform(() => api(`${root}/resources/${resource.id}`, { method: 'DELETE', body: { reason: 'Removed from library.' } })); }}>Remove</button></>}
                    {data?.admin && !room.archived && resource.status === 'published' && <button type="button" disabled={busy} onClick={() => perform(() => api(`${root}/resources/${resource.id}`, { method: 'PATCH', body: { pinned: !resource.pinned } }))}>{resource.pinned ? 'Unpin' : 'Pin'}</button>}
                    {data?.admin && !room.archived && resource.status === 'pending' && <><button type="button" disabled={busy} onClick={() => { setError(''); setReview({ id: resource.id, decision: 'approve', reason: '' }); }}>Approve</button><button type="button" disabled={busy} onClick={() => { setError(''); setReview({ id: resource.id, decision: 'reject', reason: '' }); }}>Reject</button></>}
                </div></div>
            </article>)}</div>
            {data?.nextOffset != null && <button type="button" className={styles.loadMore} disabled={more} onClick={loadMore}>{more ? 'Loading…' : `Load more resources (${rows.length} of ${data.total})`}</button>}
        </section>}
        {editor && <ResourceEditor room={room} editor={editor} setEditor={setEditor} folders={folders} busy={busy} error={error} onSave={saveResource} onClose={closeEditor} />}
        {folderEditor && <FolderEditor editor={folderEditor} setEditor={setFolderEditor} folders={folders} busy={busy} error={error} onClose={closeEditor} onSave={event => { event.preventDefault(); perform(() => api(`${root}/resource-folders`, { method: 'POST', body: folderEditor })); }} />}
        {review && <ResourceReview review={review} setReview={setReview} busy={busy} error={error} onClose={closeEditor} onSave={event => { event.preventDefault(); perform(() => api(`${root}/resources/${review.id}/review`, { method: 'PATCH', body: { decision: review.decision, reason: review.reason.trim() || (review.decision === 'approve' ? 'Approved for the room.' : '') } })); }} />}
    </section>;
}
