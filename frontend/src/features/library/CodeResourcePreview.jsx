import { useEffect, useMemo, useState } from 'react';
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

export default function CodeResourcePreview({ resource, onClose }) {
    const [preview, setPreview] = useState(null);
    const [tokens, setTokens] = useState(null);
    const [error, setError] = useState('');
    const [attempt, setAttempt] = useState(0);
    const [copyResult, setCopyResult] = useState(null);
    const source = preview?.source;
    const lineNumbers = useMemo(() => {
        if (source === undefined) return '';
        const count = (source.match(/\r\n|\r|\n/g)?.length ?? 0) + 1;
        return Array.from({ length: count }, (_, index) => index + 1).join('\n');
    }, [source]);
    useEffect(() => {
        const controller = new AbortController();
        let stopHighlighting;
        const url = resource.codePreviewUrl.slice('/api'.length);
        api(url, { signal: controller.signal }).then(result => {
            if (controller.signal.aborted) return;
            setPreview(result);
            stopHighlighting = highlight(result, setTokens);
        }).catch(failure => {
            if (!controller.signal.aborted) setError(failure.message);
        });
        return () => { controller.abort(); stopHighlighting?.(); };
    }, [resource.codePreviewUrl, attempt]);

    async function copyCode() {
        try {
            await navigator.clipboard.writeText(source);
            setCopyResult('copied');
        } catch {
            setCopyResult('failed');
        }
    }

    return <Modal title={resource.title} onClose={onClose} focusField={false} className={styles.dialog}>
        <div className={styles.toolbar}>
            {resource.fileName !== resource.title && <span>{resource.fileName}</span>}
            <div className={styles.actions}>
                <button type="button" disabled={!preview} onClick={copyCode} aria-live="polite">
                    <LibraryIcon name={copyResult === 'copied' ? 'check' : 'copy'} size={16} />
                    {copyResult === 'copied' ? 'Copied' : 'Copy code'}
                </button>
                <a href={resource.downloadUrl}><LibraryIcon name="download" size={16} />Download</a>
            </div>
        </div>
        {copyResult === 'failed' && <p className={styles.copyError} role="alert">Clipboard unavailable. Select the code to copy it.</p>}
        {error ? <div className={styles.error}>
            <p role="alert">{error}</p>
            <button type="button" onClick={() => { setError(''); setAttempt(value => value + 1); }}>Try again</button>
        </div> : preview ? <>
            <div className={styles.source} dir="ltr" tabIndex={0} role="region" aria-label="Source code">
                <pre className={styles.lineNumbers} aria-hidden="true">{lineNumbers}</pre>
                <pre className={styles.lines}><code>{tokens ? tokens.map(renderToken) : source}</code></pre>
            </div>
            {preview.truncated && <p className={styles.limit}>Showing the first 64 KB. Download the file to see the rest.</p>}
        </> : <p className={styles.loading} role="status">Loading code…</p>}
    </Modal>;
}
