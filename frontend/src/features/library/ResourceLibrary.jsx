import { FILE_SIZE_LABEL } from '../../app/uploadLimits.js';
import LibraryLoading from './LibraryLoading';
import CodeResourcePreview from './CodeResourcePreview';
import PdfResourcePreview from './PdfResourcePreview';
import { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { api } from '../../api';
import LibraryIcon, { FolderPicture, ResourcePicture } from './LibraryIcon';
import { FolderEditor, ResourceAddDialog, ResourceEditor, ResourceReview } from './LibraryDialogs';
import { folderLocation, folderTrail } from './libraryFolders';
import LibraryPicker from './LibraryPicker';
import useLibraryResources from './useLibraryResources';
import styles from './ResourceLibrary.module.css';
import { FloatingLibraryActions, LibraryItemMenu, LibraryOperationDialog } from './LibraryActions';
import RoomDocuments from '../collaboration/RoomDocuments';
import ShareDialog from '../sharing/ShareDialog';
import useLibraryFileDrop, { uploadAccept, uploadError } from './useLibraryFileDrop';

const blank = { title: '', description: '', kind: 'note', content: '', folderId: '', tags: '', version: '1', source: null };
const statusLabels = { published: 'Published', pending: 'Awaiting approval', rejected: 'Rejected' };
const globalFilters = { saved: 'Bookmarked resources', pending: 'Submissions awaiting approval', rejected: 'Rejected submissions' };
const kindLabels = { file: 'File', note: 'Note', link: 'Link' };
const countLabel = (number, word) => `${number} ${word}${number === 1 ? '' : 's'}`;
function fileForm(fields, file) {
    const body = new FormData();
    body.append('metadata', JSON.stringify(fields));
    body.append('file', file);
    return body;
}

function fileTitle(file) {
    return file?.name.slice(0, 150) ?? '';
}

function fileSize(size) {
    return size >= 1024 * 1024 ? `${(size / (1024 * 1024)).toFixed(1)} MB` : size >= 1024 ? `${Math.ceil(size / 1024)} KB` : `${size} B`;
}

function PdfResourceLink({ resource, inApp }) {
    const { search, hash, state } = useLocation();
    if (!inApp) return <a className={styles.pdfOpen} href={resource.previewUrl} target="_blank" rel="noopener noreferrer"
        aria-label={`Open ${resource.title} as PDF in a new tab`} title="Open PDF in a new tab">
        {resource.title}<LibraryIcon name="external" size={13} />
    </a>;

    // Push even though the folder URL stays the same. Back and the close button both pop this entry.
    return <Link className={styles.pdfOpen} to={{ search, hash }} replace={false} preventScrollReset
        state={{ ...state, libraryPdfId: resource.id }} aria-label={`Open ${resource.title} as PDF`}>
        {resource.title}
    </Link>;
}

export default function ResourceLibrary({ room, mobile = false, groups = [], revision, listingRevision, cache, refreshLibrary }) {
    const [params, setParams] = useSearchParams();
    const { state: locationState } = useLocation();
    const inAppPdf = mobile || window.matchMedia('(display-mode: standalone), (pointer: coarse)').matches || navigator.standalone;
    const pdfPreviewId = locationState?.libraryPdfId;
    const navigate = useNavigate();
    const focus = Number(params.get('resource'));
    const codePreviewId = Number(params.get('codePreview'));
    const [focused, setFocused] = useState(null);
    const [query, setQuery] = useState(''), [search, setSearch] = useState('');
    const [filter, setFilter] = useState(params.get('review') === 'pending' ? 'pending' : 'all');
    const [kind, setKind] = useState('all'), [sort, setSort] = useState('name');
    const [editor, setEditor] = useState(null), [folderEditor, setFolderEditor] = useState(null), [review, setReview] = useState(null);
    const [busy, setBusy] = useState(false), [error, setError] = useState('');
    const [selectionMode, setSelectionMode] = useState(false), [selection, setSelection] = useState([]);
    const [menu, setMenu] = useState(null), [operation, setOperation] = useState(null), [sharing, setSharing] = useState(null), [notice, setNotice] = useState('');
    const [layout, setLayout] = useState(() => {
        try { const saved = localStorage.getItem('compose.library-layout'); return ['grid', 'large', 'list'].includes(saved) ? saved : 'grid'; } catch { return 'grid'; }
    });
    function changeLayout(value) { setLayout(value); try { localStorage.setItem('compose.library-layout', value); } catch { /* Layout still works when storage is unavailable. */ } }
    const [adding, setAdding] = useState(false);
    const [previewResource, setPreviewResource] = useState(null);
    const [uploadFailures, setUploadFailures] = useState([]);
    const filePicker = useRef(null);
    const searchField = useRef(null);
    const uploadsAllowed = !room.archived && (room.effectivePermissions?.upload_files ?? room.settings?.allowUploads !== false);
    const { dragging, dropHandlers } = useLibraryFileDrop(chooseFile, !uploadsAllowed || busy || Boolean(editor || adding || folderEditor || review || operation || sharing || codePreviewId || pdfPreviewId));
    const folderHintId = useId();
    const root = `/room/${encodeURIComponent(room.token)}`;
    const linkedResource = focused?.id === focus ? focused : null;
    const folderId = params.has('folder') ? Number(params.get('folder')) || null : linkedResource?.folderId || null;
    const searching = Boolean(search.trim());
    const globalView = searching || Boolean(globalFilters[filter]);
    const options = new URLSearchParams({ q: search.trim(), kind, status: filter, sort });
    if (!globalView) options.set('folder', folderId || 'root');
    const documentsTab = params.get('library') === 'documents' || params.has('document') || params.get('view') === 'documents';
    const scope = JSON.stringify([room.userId, room.role, room.archived, revision, listingRevision]);
    const path = documentsTab ? null : `${root}/resources?${options}`;
    const { data, folders, error: loadError, loadMore, more } = useLibraryResources(path, scope, cache);
    const trail = folderTrail(folderId, folders);
    const currentFolder = trail.at(-1);
    const visibleFolders = globalFilters[filter] ? [] : folders.filter(folder => searching
        ? `${folderLocation(folder.id, folders)} ${folder.description}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())
        : (folder.parentId || null) === folderId);
    // The API already supplies folders in the same natural order as resource titles.
    if (sort !== 'name') visibleFolders.sort((a, b) => sort === 'oldest' ? a.id - b.id : b.id - a.id);
    const resources = data?.resources || [];
    const rows = linkedResource && !searching && kind === 'all' && filter === 'all' && linkedResource.folderId === folderId && !resources.some(row => row.id === linkedResource.id)
        ? [linkedResource, ...resources] : resources;
    const pdfPreview = pdfPreviewId && rows.find(row => row.id === pdfPreviewId && row.previewUrl);
    const codePreview = previewResource?.id === codePreviewId ? previewResource : rows.find(row => row.id === codePreviewId && row.codePreviewUrl);
    const message = error || loadError;
    const missingFolder = data && folderId && !currentFolder;

    useEffect(() => {
        const timer = setTimeout(() => setSearch(query), 250);
        return () => clearTimeout(timer);
    }, [query]);
    useEffect(() => {
        if (documentsTab || !focus) return;
        const controller = new AbortController();
        api(`${root}/resources/${focus}`, { signal: controller.signal }).then(resource => {
            if (!controller.signal.aborted) setFocused(resource);
        }).catch(failure => { if (!controller.signal.aborted) setError(failure.message); });
        return () => controller.abort();
    }, [root, focus, revision, listingRevision, documentsTab]);
    useEffect(() => {
        if (!focus || !data) return;
        document.getElementById(`library-resource-${focus}`)?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }, [focus, data]);
    useEffect(() => {
        if (documentsTab || !codePreviewId || codePreview) return;
        const controller = new AbortController();
        api(`${root}/resources/${codePreviewId}`, { signal: controller.signal }).then(resource => {
            if (controller.signal.aborted) return;
            if (!resource.codePreviewUrl) throw new Error('This resource has no code preview.');
            setPreviewResource(resource);
        }).catch(failure => {
            if (!controller.signal.aborted) {
                setError(failure.message);
                setParams(previous => {
                    const next = new URLSearchParams(previous);
                    next.delete('codePreview');
                    return next;
                }, { replace: true, preventScrollReset: true });
            }
        });
        return () => controller.abort();
    }, [root, codePreviewId, codePreview, setParams, documentsTab]);

    function openCodePreview(resource) {
        setPreviewResource(resource);
        const next = new URLSearchParams(params);
        next.set('codePreview', resource.id);
        setParams(next, { state: { ...locationState, codePreviewEntry: resource.id }, preventScrollReset: true });
    }

    function closeCodePreview() {
        if (locationState?.codePreviewEntry === codePreviewId) {
            navigate(-1);
        } else {
            const next = new URLSearchParams(params);
            next.delete('codePreview');
            setParams(next, { replace: true, preventScrollReset: true });
        }
    }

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
        setQuery(''); setSearch(''); setSelection([]); setSelectionMode(false); setError('');
        if (globalFilters[filter]) setFilter('all');
        setParams(previous => {
            const next = new URLSearchParams(previous);
            next.delete('resource');
            next.delete('codePreview');
            next.delete('review');
            if (id) next.set('folder', id); else next.delete('folder');
            return next;
        }, { preventScrollReset: true });
    }
    function startFolder() { setError(''); setFolderEditor({ name: '', description: '', parentId: folderId }); }
    function startResource() { setError(''); setAdding(true); }
    function chooseKind(kind) { setAdding(false); setError(''); setEditor({ ...blank, kind, folderId: folderId || '' }); }
    function chooseFile(files) {
        if (!uploadsAllowed || busy || !files.length) return;
        if (files.length > 1) {
            if (editor) setError('Choose one replacement file.');
            else uploadFiles(files);
            return;
        }
        const [file] = files;
        const issue = uploadError(file);
        if (issue) { setError(issue); return; }
        setError(''); setAdding(false); setUploadFailures([]);
        setEditor(previous => previous?.kind === 'file' && !previous.id
            ? { ...previous, file, title: !previous.title || previous.title === fileTitle(previous.file) ? fileTitle(file) : previous.title }
            : { ...blank, kind: 'file', file, title: fileTitle(file), folderId: folderId || '' });
    }

    async function uploadFiles(files) {
        setAdding(false); setBusy(true); setError(''); setUploadFailures([]);
        const failures = [];
        let uploaded = 0;
        let pending = 0;
        try {
            for (const [index, file] of files.entries()) {
                setNotice(`Uploading files (${index + 1} of ${files.length})…`);
                const issue = uploadError(file);
                if (issue) { failures.push(`${file.name} — ${issue}`); continue; }

                const fields = { kind: 'file', title: fileTitle(file), folderId };
                const send = () => api(`${root}/resources`, { method: 'POST', body: fileForm(fields, file) });
                try {
                    const result = await send().catch(async failure => {
                        if (failure.status !== 429) throw failure;
                        // The upload limiter rejects the request before the resource is written.
                        await new Promise(resolve => setTimeout(resolve, 5000));
                        return send();
                    });
                    uploaded++;
                    if (result.status === 'pending') pending++;
                } catch (failure) {
                    failures.push(`${file.name} — ${failure.message}`);
                }
            }
        } finally {
            setUploadFailures(failures);
            setNotice(uploaded ? `${countLabel(uploaded, 'file')} uploaded.${pending ? ` ${pending} awaiting approval.` : ''}` : '');
            if (uploaded) refreshLibrary();
            setBusy(false);
        }
    }

    async function perform(action) {
        if (busy) return;
        setBusy(true); setError('');
        try {
            await action(); setEditor(null); setFolderEditor(null); setReview(null); refreshLibrary();
        } catch (failure) { setError(failure.message); }
        finally { setBusy(false); }
    }
    function saveResource(event) {
        event.preventDefault();
        if (editor.kind === 'file' && !editor.id && !editor.file) { setError('Choose a file to upload.'); return; }
        perform(async () => {
            const fields = { title: editor.title, description: editor.description, kind: editor.kind, content: editor.content, version: editor.version,
                folderId: editor.folderId ? Number(editor.folderId) : null, tags: editor.tags.split(',').map(tag => tag.trim()).filter(Boolean),
                source: editor.source ? { kind: editor.source.kind, id: editor.source.id } : null };
            const body = !editor.id && editor.kind === 'file' ? fileForm(fields, editor.file) : fields;
            await api(`${root}/resources${editor.id ? '/' + editor.id : ''}`, { method: editor.id ? 'PATCH' : 'POST', body });
        });
    }
    function closeEditor() { setEditor(null); setFolderEditor(null); setReview(null); setError(''); }
    function itemData(kind, row) {
        const canModerate = kind === 'resource' && data?.admin && !room.archived;
        return { kind, id: row.id, name: kind === 'folder' ? row.name : row.title,
            canPin: canModerate && row.status === 'published', pinned: row.pinned,
            canReview: canModerate && row.status === 'pending',
            canManage: !room.archived && (kind === 'folder' ? row.canManage : row.canEdit),
            canCopy: !room.archived, canShare: !room.archived && room.canMessage !== false && (kind === 'folder' || row.status === 'published'), resourceKind: row.kind };
    }
    function isSelected(item) { return selection.some(value => value.kind === item.kind && value.id === item.id); }
    function moveItemsFor(item) { return isSelected(item) ? selection : [item]; }
    function toggleSelected(item) {
        setSelection(previous => previous.some(value => value.kind === item.kind && value.id === item.id) ? previous.filter(value => value.kind !== item.kind || value.id !== item.id) : previous.length < 100 ? [...previous, item] : previous);
    }
    function openMenu(event, item) {
        event.preventDefault(); event.stopPropagation();
        const bounds = event.currentTarget.getBoundingClientRect();
        setMenu({ item, anchor: event.currentTarget.matches('button') ? event.currentTarget : event.currentTarget.querySelector('button[aria-haspopup="menu"]') || event.currentTarget, x: event.clientX || bounds.left, y: event.clientY || bounds.bottom });
    }
    function actionFor(action, item) {
        if (action === 'select') { setSelectionMode(true); if (!isSelected(item)) setSelection(previous => previous.length < 100 ? [...previous, item] : previous); }
        else if (action === 'share') setSharing({ kind: item.kind, id: item.id, title: item.name, resourceKind: item.resourceKind });
        else if (action === 'edit') {
            const resource = rows.find(row => row.id === item.id);
            if (!resource || busy) return;
            setError('');
            setEditor({ ...resource, folderId: resource.folderId || '', tags: resource.tags.join(', ') });
        } else if (action === 'pin') {
            perform(() => api(`${root}/resources/${item.id}`, { method: 'PATCH', body: { pinned: !item.pinned } }));
        } else if (action === 'approve' || action === 'reject') {
            if (busy) return;
            setError('');
            setReview({ id: item.id, decision: action, reason: '' });
        } else setOperation({ action, items: action === 'move' ? moveItemsFor(item) : [item] });
    }
    const filtered = searching || kind !== 'all' || filter !== 'all';
    function resetFilters() { clearFocus(); setQuery(''); setSearch(''); setKind('all'); setFilter('all'); }

    function changeSection(documents, create = false) {
        setAdding(false);
        setParams(current => {
            const next = new URLSearchParams(current);
            next.set('view', 'library');
            for (const key of ['document', 'newDocument', 'resource', 'codePreview', 'review']) next.delete(key);
            if (documents) next.set('library', 'documents'); else next.delete('library');
            if (create) next.set('newDocument', '1');
            return next;
        }, { preventScrollReset: true });
    }
    const sections = <nav className={styles.sections} aria-label="Library sections">
        <button type="button" aria-current={!documentsTab ? 'page' : undefined} onClick={() => changeSection(false)}>Resources</button>
        <button type="button" aria-current={documentsTab ? 'page' : undefined} onClick={() => changeSection(true)}>Live documents</button>
    </nav>;
    if (documentsTab) return <RoomDocuments key={params.get('newDocument') || 'documents'} room={room} revision={revision} libraryNavigation={sections} />;

    const library = <section className={styles.library} data-view={layout} aria-label="Resource Library">
        <header className={styles.header}>
            <div>
                <h1>Resource Library</h1>
                {!mobile && <p>Files, references and live documents for your room.</p>}
            </div>
            {!mobile && !room.archived && <div className={styles.headerActions}>
                <button type="button" disabled={busy} onClick={startFolder}><LibraryIcon name="folderAdd" />New folder</button>
                <button type="button" className={styles.primary} disabled={busy} onClick={startResource}><LibraryIcon name="resourceAdd" />Add resource</button>
            </div>}
        </header>
        {sections}
        <div className={styles.toolbar}>
            <div data-search-field className={styles.search}>
                <label><LibraryIcon name="search" /><input ref={searchField} type="search" aria-label="Search library" maxLength={200} value={query} onChange={event => { clearFocus(); setSelection([]); setQuery(event.target.value); }} placeholder="Search files, notes, links or tags…" /></label>
                {query && <button type="button" aria-label="Clear search" onClick={() => { setQuery(''); setSearch(''); searchField.current?.focus(); }}><LibraryIcon name="close" size={16} /></button>}
            </div>
            <div className={styles.filterControls}>
                <LibraryPicker label="Resource type" icon="filter" value={kind} options={[{value:'all',label:'All types'},{value:'file',label:'Files'},{value:'link',label:'Links'},{value:'note',label:'Notes'}]} onChange={value => { clearFocus(); setSelection([]); setKind(value); }} />
                <LibraryPicker label="Show resources" value={filter} options={[{value:'all',label:'All resources'},{value:'saved',label:'Bookmarked'},{value:'published',label:'Published'},{value:'pending',label:'Awaiting approval'},{value:'rejected',label:'Rejected'}]} onChange={value => { clearFocus(); setSelection([]); setFilter(value); }} />
                {filtered && <button className={styles.clearFilters} type="button" onClick={resetFilters} aria-label="Clear filters"><LibraryIcon name="close" size={16} /></button>}
            </div>
        </div>
        {(!mobile || folderId || globalView) && <div className={styles.locationBar}>
            <nav className={styles.breadcrumbs} aria-label="Folder location">
                <button type="button" onClick={() => openFolder(null)} aria-current={!folderId ? 'page' : undefined}>Library</button>
                {trail.map((folder, index) => <span key={folder.id}><LibraryIcon name="chevron" size={12} /><button type="button" title={folder.name} aria-current={index === trail.length - 1 ? 'page' : undefined} onClick={() => openFolder(folder.id)}>{folder.name}</button></span>)}
            </nav>
        </div>}
        {notice && <p className={styles.searchScope} role="status">{notice}</p>}
        {uploadFailures.length > 0 && <div className={styles.uploadError} role="alert">
            <strong>Some files could not be uploaded.</strong>
            <ul>{uploadFailures.map((failure, index) => <li key={index}>{failure}</li>)}</ul>
        </div>}
        {currentFolder?.description && !searching && <p className={styles.folderDescription}>{currentFolder.description}</p>}
        {globalView && <p className={styles.searchScope}>{searching ? 'Searching across every folder in this room.' : `${globalFilters[filter]} across all folders.`}</p>}
        {message && !editor && !adding && !folderEditor && !review && <div role="alert" className={styles.error}>{message}<button type="button" onClick={() => { setError(''); refreshLibrary(); }}>Try again</button></div>}
        {missingFolder && <div className={styles.empty}><LibraryIcon name="folder" size={32} /><h2>Folder no longer available</h2><button type="button" onClick={() => openFolder(null)}>Back to library</button></div>}
        {data && selectionMode && <div className={styles.selectionBar} role="region" aria-label="Selected items">
            <span role="status">{selection.length} selected</span>
            <button type="button" disabled={!selection.length || room.archived} onClick={() => setOperation({ action: 'copy', items: selection })}><LibraryIcon name="copy" size={16} />Copy</button>
            <button type="button" disabled={!selection.length || selection.some(item => !item.canManage)} onClick={() => setOperation({ action: 'move', items: selection })}><LibraryIcon name="move" size={16} />Move</button>
            <button type="button" disabled={!selection.length || selection.some(item => !item.canManage)} onClick={() => setOperation({ action: 'delete', items: selection })}><LibraryIcon name="trash" size={16} />Delete</button>
            <button type="button" onClick={() => { setSelectionMode(false); setSelection([]); }}>Cancel</button>
        </div>}
        {!missingFolder && <section className={styles.resources} data-dragging={dragging} {...dropHandlers} aria-labelledby={`${folderHintId}-resources`}>
            <div className={styles.sectionHeading}><h2 id={`${folderHintId}-resources`}>{searching ? 'Search results' : filter === 'saved' ? 'Bookmarks' : filter === 'pending' ? 'Awaiting approval' : filter === 'rejected' ? 'Rejected' : 'Contents'}{data && <span>{data.total + visibleFolders.length}</span>}</h2>
                <div className={styles.viewControls}>
                    <LibraryPicker label="Sort library items" value={sort} options={[{value:'name',label:'Name A–Z'},{value:'newest',label:'Newest first'},{value:'oldest',label:'Oldest first'}]} onChange={setSort} />
                    <LibraryPicker label="Library layout" icon={layout === 'list' ? 'list' : 'grid'} value={layout} options={[{value:'grid',label:'Compact grid',icon:'grid',description:'Two columns on mobile; more on desktop'},{value:'large',label:'Large grid',icon:'largeGrid',description:'One column on mobile; larger desktop cards'},{value:'list',label:'List',icon:'list',description:'One item per row'}]} onChange={changeLayout} />
                </div>
            </div>
            {dragging && <div className={styles.directoryDrop} aria-hidden="true"><LibraryIcon name="upload" size={32} /><strong>Drop to add files</strong><span>Multiple files upload with their original names.</span></div>}
            {data && rows.length === 0 && visibleFolders.length === 0 && <div className={styles.empty}>
                <LibraryIcon name={filtered ? 'search' : 'folder'} size={32} />
                <h2>{filtered ? 'No matching resources' : 'This folder is empty'}</h2>
                <p>{filtered ? 'Try another name or tag, or change your filters.' : 'Add a file, link or note, or create a folder to organize your work.'}</p>
                {filtered ? <button type="button" onClick={resetFilters}>Clear filters</button> : !room.archived && <button type="button" onClick={startResource}><LibraryIcon name="resourceAdd" />Add a resource</button>}
            </div>}
            {!data && !loadError && <LibraryLoading />}
            {data && <div className={styles.itemGrid}>
                {visibleFolders.map(folder => {
                const children = folders.filter(item => item.parentId === folder.id).length;
                const item = itemData('folder', folder);
                return <div key={`folder-${folder.id}`} className={styles.folderCard} data-selected={isSelected(item)} data-selecting={selectionMode} onContextMenu={event => openMenu(event, item)}>
                    {selectionMode && <label className={styles.folderCheckbox}><input type="checkbox" aria-label={`Select folder ${folder.name}`} checked={isSelected(item)} onChange={() => toggleSelected(item)} /></label>}
                    <button type="button" className={styles.folderOpen} aria-label={`${selectionMode ? 'Select' : 'Open'} folder ${folder.name}`} aria-pressed={selectionMode ? isSelected(item) : undefined} onClick={() => selectionMode ? toggleSelected(item) : openFolder(folder.id)}>
                        <span className={styles.folderCardTop}><FolderPicture /></span><strong>{folder.name}</strong>
                        <span className={styles.folderCount}>{countLabel(children + (folder.resourceCount ?? 0), 'item')}</span>
                        {searching && <span className={styles.folderPath} title={folderLocation(folder.parentId, folders)}>{folderLocation(folder.parentId, folders)}</span>}
                    </button>
                    <button type="button" className={styles.itemMore} aria-label={`Actions for folder ${folder.name}`} aria-haspopup="menu" onClick={event => openMenu(event, item)}><LibraryIcon name="more" size={18} /></button>
                </div>;
            })}
                {rows.map(resource => <article key={`resource-${resource.id}`} id={`library-resource-${resource.id}`} data-highlighted={resource.id === focus} data-selected={isSelected(itemData('resource', resource))} data-selecting={selectionMode} className={styles.resourceCard} onContextMenu={event => openMenu(event, itemData('resource', resource))}>
                <div className={styles.resourceHead}>{selectionMode && <label className={styles.resourceCheckbox}><input type="checkbox" aria-label={`Select resource ${resource.title}`} checked={isSelected(itemData('resource', resource))} onChange={() => toggleSelected(itemData('resource', resource))} /></label>}<span className={styles.resourceIcon}><ResourcePicture resource={resource} /></span><div className={styles.resourceTitle}>
                    <div className={styles.resourceMeta}><span>{resource.source?.kind === 'document' ? 'Live document' : resource.kind === 'file' ? resource.fileName?.split('.').at(-1)?.toUpperCase() || 'File' : kindLabels[resource.kind]}</span>{resource.kind === 'file' && <span>{fileSize(resource.size)}</span>}{resource.source?.kind !== 'document' && <span>Version {resource.version}</span>}{resource.pinned && <span><LibraryIcon name="pin" size={12} />Pinned</span>}{resource.status !== 'published' && <span className={styles.status} data-status={resource.status}>{statusLabels[resource.status]}</span>}</div>
                    <h3>{resource.previewUrl && !selectionMode
                        ? <PdfResourceLink resource={resource} inApp={inAppPdf} />
                        : resource.title}</h3>
                    <p>{resource.author} <span aria-hidden="true">·</span> <time dateTime={resource.createdAt}>{new Date(resource.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</time></p>
                </div>
                {resource.status === 'published' && <button type="button" className={styles.bookmark} disabled={busy} aria-label={`${resource.bookmarked ? 'Remove bookmark from' : 'Bookmark'} ${resource.title}`} aria-pressed={resource.bookmarked}
                    onClick={() => perform(() => api(`${root}/resources/${resource.id}/bookmark`, { method: 'PUT', body: { bookmarked: !resource.bookmarked } }))}><LibraryIcon name="bookmark" /></button>}
                <button type="button" className={styles.itemMoreInline} aria-label={`Actions for resource ${resource.title}`} aria-haspopup="menu" onClick={event => openMenu(event, itemData('resource', resource))}><LibraryIcon name="more" size={18} /></button></div>
                {globalView && <button type="button" className={styles.resourceLocation} title={folderLocation(resource.folderId, folders)} onClick={() => openFolder(resource.folderId)}><LibraryIcon name="folder" size={14} />{folderLocation(resource.folderId, folders)}</button>}
                {resource.description && <p className={styles.description}>{resource.description}</p>}
                {resource.tags.length > 0 && <div className={styles.tags}>{resource.tags.map(tag => <button key={tag} type="button" onClick={() => { clearFocus(); setQuery(tag); setSearch(tag); }}>{tag}</button>)}</div>}
                {resource.kind === 'note' && <details className={styles.note}><summary>Read note</summary><p>{resource.content}</p></details>}
                {resource.source && <Link className={styles.source} to={resource.source.url}>Related: {resource.source.title}</Link>}
                {resource.reason && <p className={styles.reviewReason}>Review: {resource.reason}</p>}
                <div className={styles.resourceFooter}><div className={styles.resourceLinks}>
                    {resource.kind === 'link' && (resource.source?.kind === 'document' ? <Link to={resource.source.url}><LibraryIcon name="file" size={16} />Open live document</Link> : <a href={resource.content} target="_blank" rel="noreferrer"><LibraryIcon name="external" size={15} />Open link</a>)}
                    {resource.codePreviewUrl && !selectionMode && <button type="button" className={styles.codePreviewButton}
                        aria-label={`Preview code for ${resource.title}`} onClick={() => openCodePreview(resource)}>
                        <LibraryIcon name="code" size={16} />Preview
                    </button>}
                    {resource.downloadUrl && <a href={resource.downloadUrl}><LibraryIcon name="download" size={16} />Download<span className={styles.fileName} title={resource.fileName}>{resource.fileName}</span></a>}
                </div></div>
            </article>)}</div>}
            {uploadsAllowed && <div className={styles.dropHint}>
                <LibraryIcon name="upload" size={18} /><span>Drop files here <span className={styles.dropLimit}>· Up to {FILE_SIZE_LABEL} each</span></span>
                <button type="button" disabled={busy} onClick={() => { setError(''); filePicker.current.click(); }}>Choose file</button>
                <input ref={filePicker} hidden type="file" multiple disabled={busy} accept={uploadAccept} aria-label="Upload resource file" onChange={event => { if (event.target.files.length) chooseFile(Array.from(event.target.files)); event.target.value = ''; }} />
            </div>}
            {data?.nextOffset != null && <button type="button" className={styles.loadMore} disabled={more} onClick={loadMore}>{more ? 'Loading…' : `Load more resources (${rows.length} of ${data.total})`}</button>}
        </section>}
        {pdfPreview && <PdfResourcePreview key={pdfPreview.id} resource={pdfPreview} onClose={() => navigate(-1)} />}
        {codePreview && <CodeResourcePreview key={codePreview.id} resource={codePreview} onClose={closeCodePreview}
            onSaved={refreshLibrary} />}
        {menu && <LibraryItemMenu menu={menu} busy={busy} canMove={!room.archived && moveItemsFor(menu.item).every(item => item.canManage)}
            onClose={() => setMenu(null)} onAction={actionFor} />}
        {operation && <LibraryOperationDialog room={room} operation={operation} folders={folders} onClose={() => setOperation(null)} onDone={() => { clearFocus(); setFocused(null); setSelection([]); setSelectionMode(false); refreshLibrary(); setNotice('Library updated.'); }} />}
        {sharing && <ShareDialog room={room} groups={groups} source={sharing} onClose={() => setSharing(null)} onSent={() => setNotice('Shared to the selected group.')} />}
        {adding && <ResourceAddDialog onDocument={() => changeSection(true, true)} allowUploads={uploadsAllowed} onChoose={chooseKind} onFiles={chooseFile} error={error} onClose={() => { setAdding(false); setError(''); }} />}
        {editor && <ResourceEditor room={room} editor={editor} setEditor={setEditor} folders={folders} busy={busy} error={error} onFiles={chooseFile} onSave={saveResource} onClose={closeEditor} />}
        {folderEditor && <FolderEditor editor={folderEditor} setEditor={setFolderEditor} folders={folders} busy={busy} error={error} onClose={closeEditor} onSave={event => { event.preventDefault(); perform(() => api(`${root}/resource-folders`, { method: 'POST', body: folderEditor })); }} />}
        {review && <ResourceReview review={review} setReview={setReview} busy={busy} error={error} onClose={closeEditor} onSave={event => { event.preventDefault(); perform(() => api(`${root}/resources/${review.id}/review`, { method: 'PATCH', body: { decision: review.decision, reason: review.reason.trim() || (review.decision === 'approve' ? 'Approved for the room.' : '') } })); }} />}
    </section>;
    return <>
        {library}
        {mobile && !room.archived && !selectionMode && <FloatingLibraryActions
            busy={busy} onFolder={startFolder} onResource={startResource} />}
    </>;
}
