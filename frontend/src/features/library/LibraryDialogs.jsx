import Modal from '../../components/Modal';
import WorkSourcePicker from '../rooms/WorkSourcePicker';
import { folderLocation, folderOptions } from './libraryFolders';
import styles from './ResourceLibrary.module.css';

function FolderOptions({ folders }) {
    return <><option value="">Library root</option>{folderOptions(folders).map(folder => <option key={folder.id} value={folder.id}>{folder.path}</option>)}</>;
}

export function ResourceEditor({ room, editor, setEditor, folders, busy, error, onSave, onClose }) {
    const change = (name, value) => setEditor(previous => ({ ...previous, [name]: value }));
    return <Modal title={editor.id ? 'Edit resource' : 'Add resource'} busy={busy} onClose={onClose}>
        <form className={styles.form} onSubmit={onSave}>
            <fieldset disabled={busy}>
                {!editor.id && <label>Resource type<select value={editor.kind} onChange={event => change('kind', event.target.value)}><option value="note">Shared note</option><option value="link">External link</option>{room.settings?.allowUploads !== false && <option value="file">Upload file</option>}</select></label>}
                <label>Title<input required maxLength={150} value={editor.title} onChange={event => change('title', event.target.value)} /></label>
                <label>Folder<select value={editor.folderId} onChange={event => change('folderId', event.target.value)}><FolderOptions folders={folders} /></select></label>
                <label>Description <span className={styles.optional}>Optional</span><textarea maxLength={3000} rows={2} value={editor.description} onChange={event => change('description', event.target.value)} /></label>
                {editor.kind === 'note' && <label>Note<textarea required rows={6} maxLength={12000} value={editor.content} onChange={event => change('content', event.target.value)} /></label>}
                {editor.kind === 'link' && <label>URL<input type="url" required value={editor.content} onChange={event => change('content', event.target.value)} placeholder="https://" /></label>}
                {editor.kind === 'file' && !editor.id && <label>File <span className={styles.optional}>Up to 10 MB</span><input type="file" required accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.csv,.png,.jpg,.jpeg" onChange={event => change('file', event.target.files[0])} /></label>}
                <details className={styles.advanced}><summary>Tags, version & related room work</summary><div>
                    <label>Tags (comma separated)<input value={editor.tags} onChange={event => change('tags', event.target.value)} placeholder="e.g. lecture, revision" /></label>
                    <label>Version label<input required maxLength={40} value={editor.version} onChange={event => change('version', event.target.value)} /></label>
                    <WorkSourcePicker token={room.token} value={editor.source} onChange={value => change('source', value)} disabled={busy} kinds={['document', 'message', 'file', 'pin', 'video-note', 'task', 'deadline', 'announcement']} />
                </div></details>
            </fieldset>
            {error && <p role="alert" className={styles.error}>{error}</p>}
            <div className={styles.formActions}><button type="button" disabled={busy} onClick={onClose}>Cancel</button><button className={styles.primary} disabled={busy}>{busy ? 'Saving…' : 'Save resource'}</button></div>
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
