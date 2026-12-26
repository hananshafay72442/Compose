import { FILE_SIZE_LABEL } from '../../app/uploadLimits.js';
import { useRef } from 'react';
import LibraryIcon from './LibraryIcon';
import LibraryUpload from './LibraryUpload';
import { uploadAccept } from './useLibraryFileDrop';
import Modal from '../../components/Modal';
import WorkSourcePicker from '../rooms/WorkSourcePicker';
import { folderLocation, folderOptions } from './libraryFolders';
import styles from './ResourceLibrary.module.css';

function FolderOptions({ folders }) {
    return <><option value="">Library root</option>{folderOptions(folders).map(folder => <option key={folder.id} value={folder.id}>{folder.path}</option>)}</>;
}

export function ResourceAddDialog({ allowUploads, onChoose, onFiles, onDocument, error, onClose }) {
    const input = useRef(null);
    const choices = [
        ...(onDocument ? [{ kind: 'document', label: 'Live document', description: 'Write and edit together in real time', icon: 'note' }] : []),
        { kind: 'file', label: 'Upload files', description: `Choose from your device · Up to ${FILE_SIZE_LABEL} each`, icon: 'upload' },
        { kind: 'link', label: 'Add link', description: 'Share a website or online reference', icon: 'link' },
        { kind: 'note', label: 'Write note', description: 'Keep useful information in the library', icon: 'note' },
    ];
    return <Modal title="Add resource" focusField={false} onClose={onClose}>
        <div className={styles.resourceChoices}>
            <input ref={input} hidden type="file" multiple accept={uploadAccept} aria-label="Choose resource file" onChange={event => { if (event.target.files.length) onFiles(Array.from(event.target.files)); event.target.value = ''; }} />
            {choices.map(choice => <button key={choice.kind} type="button" disabled={choice.kind === 'file' && !allowUploads} onClick={() => choice.kind === 'file' ? input.current.click() : choice.kind === 'document' ? onDocument() : onChoose(choice.kind)}>
                <span className={styles.choiceIcon} data-kind={choice.kind}><LibraryIcon name={choice.icon} size={23} /></span>
                <span><strong>{choice.label}</strong><small>{choice.kind === 'file' && !allowUploads ? 'File uploads are disabled in this room' : choice.description}</small></span>
                <LibraryIcon name="chevron" size={16} />
            </button>)}
        </div>
        {error && <p role="alert" className={styles.uploadError}>{error}</p>}
    </Modal>;
}

export function ResourceEditor({ room, editor, setEditor, folders, busy, error, onFiles, onSave, onClose }) {
    const change = (name, value) => setEditor(previous => ({ ...previous, [name]: value }));
    return <Modal title={editor.id ? 'Edit resource' : editor.kind === 'file' ? 'Upload file' : editor.kind === 'link' ? 'Add link' : 'Write note'} busy={busy} onClose={onClose}>
        <form className={styles.form} onSubmit={onSave}>
            <fieldset disabled={busy}>
                {editor.kind === 'file' && !editor.id && <LibraryUpload file={editor.file} onFiles={onFiles} disabled={busy} />}
                <label>Title<input required maxLength={150} value={editor.title} onChange={event => change('title', event.target.value)} /></label>
                <label>Folder<select value={editor.folderId} onChange={event => change('folderId', event.target.value)}><FolderOptions folders={folders} /></select></label>
                <label>Description <span className={styles.optional}>Optional</span><textarea maxLength={3000} rows={2} value={editor.description} onChange={event => change('description', event.target.value)} /></label>
                {editor.kind === 'note' && <label>Note<textarea required rows={6} maxLength={12000} value={editor.content} onChange={event => change('content', event.target.value)} /></label>}
                {editor.kind === 'link' && <label>URL<input type="url" required value={editor.content} onChange={event => change('content', event.target.value)} placeholder="https://" /></label>}
                <details className={styles.advanced}><summary>Tags, version & related room work</summary><div>
                    <label>Tags (comma separated)<input value={editor.tags} onChange={event => change('tags', event.target.value)} placeholder="e.g. lecture, revision" /></label>
                    <label>Version label<input required maxLength={40} value={editor.version} onChange={event => change('version', event.target.value)} /></label>
                    <WorkSourcePicker token={room.token} value={editor.source} onChange={value => change('source', value)} disabled={busy} kinds={['document', 'message', 'file', 'pin', 'video-note', 'task', 'deadline', 'announcement']} />
                </div></details>
            </fieldset>
            {error && <p role="alert" className={styles.error}>{error}</p>}
            <div className={styles.formActions}><button type="button" disabled={busy} onClick={onClose}>Cancel</button><button className={styles.primary} disabled={busy || (editor.kind === 'file' && !editor.id && !editor.file)}>{busy ? 'Saving…' : 'Save resource'}</button></div>
        </form>
    </Modal>;
}

export function FolderEditor({ editor, setEditor, folders, busy, error, onSave, onClose }) {
    return <Modal title="New folder" busy={busy} onClose={onClose}>
        <form className={styles.form} onSubmit={onSave}>
            <fieldset disabled={busy}>
                <p className={styles.locationHint}>Create in <strong>{folderLocation(editor.parentId, folders)}</strong></p>
                <label>Folder name<input required maxLength={100} value={editor.name} onChange={event => setEditor({ ...editor, name: event.target.value })} placeholder="e.g. Lecture notes" /></label>
                <label>Description <span className={styles.optional}>Optional</span><textarea maxLength={1000} rows={3} value={editor.description} onChange={event => setEditor({ ...editor, description: event.target.value })} /></label>
            </fieldset>
            {error && <p role="alert" className={styles.error}>{error}</p>}
            <div className={styles.formActions}><button type="button" disabled={busy} onClick={onClose}>Cancel</button><button className={styles.primary} disabled={busy}>{busy ? 'Creating…' : 'Create folder'}</button></div>
        </form>
    </Modal>;
}

export function ResourceReview({ review, setReview, busy, error, onSave, onClose }) {
    return <Modal title={review.decision === 'approve' ? 'Approve resource' : 'Reject resource'} busy={busy} onClose={onClose}>
        <form className={styles.form} onSubmit={onSave}>
            <label>Reason<textarea disabled={busy} required={review.decision === 'reject'} maxLength={500} value={review.reason} onChange={event => setReview({ ...review, reason: event.target.value })} /></label>
            {error && <p role="alert" className={styles.error}>{error}</p>}
            <div className={styles.formActions}><button type="button" disabled={busy} onClick={onClose}>Cancel</button><button className={styles.primary} disabled={busy}>{busy ? 'Saving…' : 'Confirm decision'}</button></div>
        </form>
    </Modal>;
}
