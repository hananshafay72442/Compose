import { useEffect, useState } from 'react';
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

    return <Modal title={resource.title} onClose={onClose} focusField={false} className={styles.dialog}>
        <div className={styles.toolbar}>
            {resource.fileName !== resource.title && <span>{resource.fileName}</span>}
            <a href={resource.downloadUrl}><LibraryIcon name="download" size={16} />Download</a>
        </div>
        {error ? <div className={styles.error}>
            <p role="alert">{error}</p>
            <button type="button" onClick={() => { setError(''); setAttempt(value => value + 1); }}>Try again</button>
        </div> : preview ? <>
            <pre className={styles.source} dir="ltr" tabIndex={0} role="region" aria-label="Source code">
                <code>{tokens ? tokens.map(renderToken) : preview.source}</code>
            </pre>
            {preview.truncated && <p className={styles.limit}>Showing the first 64 KB. Download the file to see the rest.</p>}
        </> : <p className={styles.loading} role="status">Loading code…</p>}
    </Modal>;
}
