import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useBlocker } from 'react-router';
import { api } from '../../api';
import Modal from '../../components/Modal';
import LibraryIcon from './LibraryIcon';
import { readCodeScroll, restoreCodeScroll } from './codeScroll';
import styles from './CodeResourcePreview.module.css';

const ResourceCodeEditor = lazy(() => import('./ResourceCodeEditor'));
const changeLabels = { added: 'Added', edited: 'Edited', removed: 'Removed nearby' };
const countLines = text => (text?.match(/\r\n|\r|\n/g)?.length ?? 0) + 1;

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
    const [saving, setSaving] = useState(null);
    const [editError, setEditError] = useState('');
    const editRequest = useRef(null);
    const previewScroller = useRef(null);
    const editorView = useRef(null);
    const previewPosition = useRef(null);
    const editing = editor !== null;
    const source = preview?.source;
    const tokens = highlighted?.preview === preview ? highlighted?.tokens : null;
    const previewPath = resource.codePreviewUrl.slice('/api'.length);
    const lineCount = countLines(source);
    const lineNumbers = useMemo(() => Array.from({ length: lineCount }, (_, index) => index + 1).join('\n'), [lineCount]);
    const savedMarks = (preview?.changes ?? []).flatMap(change => {
        if (change.line > lineCount && (change.added || preview.truncated)) return [];
        return [{
            line: Math.min(change.line, lineCount),
            length: change.added ? Math.min(change.added, lineCount - change.line + 1) : 1,
            kind: change.added ? (change.removed ? 'edited' : 'added') : 'removed',
        }];
    });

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
        if (preview && !editing) return highlight(preview, next => setHighlighted({ preview, tokens: next }));
    }, [preview, editing]);

    useEffect(() => () => editRequest.current?.abort(), []);
    useLayoutEffect(() => {
        if (!editor && previewScroller.current && previewPosition.current) {
            restoreCodeScroll(previewScroller.current, previewPosition.current);
            previewPosition.current = null;
        }
    }, [editor, preview]);

    const dirty = editing && editor.text !== editor.savedText;
    const blocker = useBlocker(dirty || Boolean(saving));
    useEffect(() => {
        if (blocker.state !== 'blocked') return;
        if (!saving && window.confirm('Discard your unsaved code changes?')) blocker.proceed();
        else blocker.reset();
    }, [blocker, saving]);

    const updateCode = useCallback(text => {
        setEditor(current => current && { ...current, text });
        setCopyResult(null);
    }, []);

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
        const position = readCodeScroll(previewScroller.current);
        previewPosition.current = position;
        setEditor({ text, initial: text, savedText: text, revision: current.revision, position });
    }

    function cancelEditing() {
        setEditor(null);
        setEditError('');
        setCopyResult(null);
    }

    async function saveCode(destination) {
        if (saving || !dirty || !editor.text) return;
        const { text, revision } = editor;
        const position = readCodeScroll(editorView.current.scrollDOM);
        setSaving(destination);
        setEditError('');
        const body = new FormData();
        body.append('metadata', JSON.stringify({ revision }));
        body.append('file', new Blob([text], { type: 'text/plain' }), resource.fileName);
        try {
            const updated = await api(`${resource.downloadUrl.slice('/api'.length)}/code`, { method: 'POST', body });
            setPreview(updated);
            previewPosition.current = position;
            const outsidePreview = updated.truncated && position.rows + position.visibleRows > countLines(updated.source);
            if (destination === 'editor' || outsidePreview) {
                setEditor(current => ({ ...current, savedText: text, revision: updated.revision, saved: true }));
            } else {
                cancelEditing();
            }
            onSaved();
        } catch (failure) {
            setEditError(failure.message);
        } finally {
            setSaving(null);
        }
    }

    function saveShortcut(event) {
        if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey || event.key.toLowerCase() !== 's') return;
        event.preventDefault();
        if (!event.repeat && !event.nativeEvent.isComposing) saveCode('editor');
    }

    async function copyCode() {
        try {
            await navigator.clipboard.writeText(editor?.text ?? source);
            setCopyResult('copied');
        } catch {
            setCopyResult('failed');
        }
    }

    return <Modal title={resource.title} onClose={onClose} onKeyDown={editor ? saveShortcut : undefined}
        busy={Boolean(saving)} focusField={false} className={styles.dialog}>
        <div className={styles.toolbar}>
            {resource.fileName !== resource.title && <span>{resource.fileName}</span>}
            <div className={styles.actions}>
                <button type="button" disabled={!preview} onClick={copyCode} aria-live="polite">
                    <LibraryIcon name={copyResult === 'copied' ? 'check' : 'copy'} size={16} />
                    {copyResult === 'copied' ? 'Copied' : 'Copy code'}
                </button>
                {editor ? <>
                    <button type="button" disabled={Boolean(saving)} onClick={cancelEditing}>Cancel</button>
                    <button type="button" className={styles.save} disabled={Boolean(saving) || !editor.text || !dirty} onClick={() => saveCode('preview')}>
                        {saving ? 'Saving…' : editor.saved && !dirty ? 'Saved' : 'Save changes'}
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
        </div> : editor ? <Suspense fallback={<p className={styles.loading} role="status">Loading editor…</p>}>
            <ResourceCodeEditor initial={editor.initial} savedText={editor.savedText} extension={preview.extension}
                onChange={updateCode} readOnlyWhileSaving={saving === 'preview'} position={editor.position} viewRef={editorView} />
        </Suspense> : preview ?
            <div ref={previewScroller} className={styles.source} dir="ltr" tabIndex={0} role="region" aria-label="Source code">
                <pre className={styles.lineNumbers} aria-hidden="true">{lineNumbers}
                    {savedMarks.map(({ line, length, kind }, index) => <span key={index}
                        className={styles.savedMark} data-change={kind}
                        title={preview.editedBy ? `${changeLabels[kind]} · ${preview.editedBy}` : changeLabels[kind]}
                        style={{ '--line-offset': line - 1, '--line-span': length }} />)}
                </pre>
                <pre className={styles.lines}><code>{tokens ? tokens.map(renderToken) : source}</code></pre>
            </div> : <p className={styles.loading} role="status">Loading code…</p>}
        {(editor || preview?.editedBy || preview?.truncated) && <footer className={styles.details}>
            {preview?.editedBy && <span>Last edited by {preview.editedBy}</span>}
            {editor ? <span id="resource-code-shortcuts" className={styles.shortcuts}>
                Alt + click to add cursors · Alt + drag to select columns · Ctrl / ⌘ + S to save and keep editing · Ctrl + M (Shift + Alt + M on Mac) to toggle Tab navigation
            </span> : <>
                {Object.entries(changeLabels).filter(([kind]) => savedMarks.some(mark => mark.kind === kind)).map(([kind, label]) =>
                    <span key={kind} className={styles.legend} data-change={kind}>{label}</span>
                )}
                {preview?.truncated && <span>Showing the first 64 KB. Download the file to see the rest.</span>}
            </>}
        </footer>}
    </Modal>;
}
