import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../../api';
import Modal from '../../components/Modal';
import LibraryIcon from './LibraryIcon';
import styles from './CodeResourcePreview.module.css';

function renderToken(node, index) {
    if (node.type === 'text') return node.value;
    return <span key={index} className={node.properties.className.join(' ')}>{node.children.map(renderToken)}</span>;
}

function highlight(preview, onComplete) {
    let worker;
    try {
        worker = new Worker(new URL('./codeHighlight.worker.js', import.meta.url), { type: 'module' });
    } catch {
        return;
    }
    const timer = setTimeout(stop, 5000);
    function stop() {
        clearTimeout(timer);
        worker.terminate();
    }
    worker.onmessage = event => { onComplete(event.data); stop(); };
    worker.onerror = event => { event.preventDefault(); stop(); };
    worker.postMessage(preview);
    return stop;
}

export default function CodeResourcePreview({ resource, onClose, onSaved }) {
    const [preview, setPreview] = useState(null);
    const [highlighted, setHighlighted] = useState(null);
    const [error, setError] = useState('');
    const [attempt, setAttempt] = useState(0);
    const [copyResult, setCopyResult] = useState(null);
    const [editor, setEditor] = useState(null);
    const [loadingEditor, setLoadingEditor] = useState(false);
    const [saving, setSaving] = useState(false);
    const [editError, setEditError] = useState('');
    const editRequest = useRef(null);
    const editorInput = useRef(null);
    const source = preview?.source;
    const tokens = highlighted?.preview === preview ? highlighted?.tokens : null;
    const previewPath = resource.codePreviewUrl.slice('/api'.length);
    const lineNumbers = useMemo(() => {
        if (source === undefined) return '';
        const count = (source.match(/\r\n|\r|\n/g)?.length ?? 0) + 1;
        return Array.from({ length: count }, (_, index) => index + 1).join('\n');
    }, [source]);

    useEffect(() => {
        const controller = new AbortController();
        api(previewPath, { signal: controller.signal }).then(result => {
            if (!controller.signal.aborted) setPreview(result);
        }).catch(failure => {
            if (!controller.signal.aborted) setError(failure.message);
        });
        return () => controller.abort();
    }, [previewPath, attempt]);

    useEffect(() => {
        if (preview) return highlight(preview, next => setHighlighted({ preview, tokens: next }));
    }, [preview]);

    useEffect(() => () => editRequest.current?.abort(), []);

    const editing = editor !== null;
    useEffect(() => {
        if (editing) editorInput.current?.focus({ preventScroll: true });
    }, [editing]);

    async function startEditing() {
        setEditError('');
        setCopyResult(null);
        let current = preview;
        if (preview.truncated) {
            const controller = new AbortController();
            editRequest.current = controller;
            setLoadingEditor(true);
            try {
                current = await api(`${previewPath}&edit=1`, { signal: controller.signal });
            } catch (failure) {
                if (!controller.signal.aborted) setEditError(failure.message);
                return;
            } finally {
                if (!controller.signal.aborted) setLoadingEditor(false);
            }
            if (controller.signal.aborted) return;
        }
        const text = current.source.replace(/\r\n?/g, '\n');
        setEditor({ text, initial: text, revision: current.revision });
    }

    function cancelEditing() {
        setEditor(null);
        setEditError('');
        setCopyResult(null);
    }

    async function saveCode() {
        if (saving || !editor.text || editor.text === editor.initial) return;
        setSaving(true);
        setEditError('');
        const body = new FormData();
        body.append('metadata', JSON.stringify({ revision: editor.revision }));
        body.append('file', new Blob([editor.text], { type: 'text/plain' }), resource.fileName);
        try {
            const updated = await api(`${resource.downloadUrl.slice('/api'.length)}/code`, { method: 'POST', body });
            setPreview(updated);
            cancelEditing();
            onSaved();
        } catch (failure) {
            setEditError(failure.message);
        } finally {
            setSaving(false);
        }
    }

    async function copyCode() {
        try {
            await navigator.clipboard.writeText(editor?.text ?? source);
            setCopyResult('copied');
        } catch {
            setCopyResult('failed');
        }
    }

    function closePreview() {
        const hasChanges = editor && editor.text !== editor.initial;
        if (!hasChanges || window.confirm('Discard your unsaved code changes?')) onClose();
    }

    return <Modal title={resource.title} onClose={closePreview} busy={saving} focusField={false} className={styles.dialog}>
        <div className={styles.toolbar}>
            {resource.fileName !== resource.title && <span>{resource.fileName}</span>}
            <div className={styles.actions}>
                <button type="button" disabled={!preview} onClick={copyCode} aria-live="polite">
                    <LibraryIcon name={copyResult === 'copied' ? 'check' : 'copy'} size={16} />
                    {copyResult === 'copied' ? 'Copied' : 'Copy code'}
                </button>
                {editor ? <>
                    <button type="button" disabled={saving} onClick={cancelEditing}>Cancel</button>
                    <button type="button" className={styles.save} disabled={saving || !editor.text || editor.text === editor.initial} onClick={saveCode}>
                        {saving ? 'Saving…' : 'Save changes'}
                    </button>
                </> : <>
                    <a href={resource.downloadUrl}><LibraryIcon name="download" size={16} />Download</a>
                    {preview?.canEdit && <button type="button" disabled={loadingEditor} onClick={startEditing}>
                        <LibraryIcon name="rename" size={16} />{loadingEditor ? 'Loading…' : 'Edit code'}
                    </button>}
                </>}
            </div>
        </div>
        {copyResult === 'failed' && <p className={styles.copyError} role="alert">Clipboard unavailable. Select the code to copy it.</p>}
        {editError && <p className={styles.copyError} role="alert">{editError}</p>}
        {error ? <div className={styles.error}>
            <p role="alert">{error}</p>
            <button type="button" onClick={() => { setError(''); setAttempt(value => value + 1); }}>Try again</button>
        </div> : editor ? <textarea ref={editorInput} className={styles.editor} aria-label="Edit code" dir="ltr" wrap="off"
            spellCheck={false} autoCapitalize="off" autoCorrect="off" autoComplete="off" disabled={saving}
            value={editor.text} onChange={event => {
                setEditor({ ...editor, text: event.target.value });
                setCopyResult(null);
            }} /> : preview ? <>
            <div className={styles.source} dir="ltr" tabIndex={0} role="region" aria-label="Source code">
                <pre className={styles.lineNumbers} aria-hidden="true">{lineNumbers}</pre>
                <pre className={styles.lines}><code>{tokens ? tokens.map(renderToken) : source}</code></pre>
            </div>
            {(preview.editedBy || preview.truncated) && <footer className={styles.details}>
                {preview.editedBy && <span>Last edited by {preview.editedBy}</span>}
                {preview.truncated && <span>Showing the first 64 KB. Download the file to see the rest.</span>}
            </footer>}
        </> : <p className={styles.loading} role="status">Loading code…</p>}
    </Modal>;
}
