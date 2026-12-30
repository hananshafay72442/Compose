import { useEffect, useRef, useState } from 'react';
import Modal from '../../components/Modal';
import LibraryIcon from './LibraryIcon';
import styles from './PdfResourcePreview.module.css';

export default function PdfResourcePreview({ resource, onClose }) {
    const container = useRef(null);
    const closing = useRef(false);
    const [position, setPosition] = useState(null);
    const controls = useRef(null);
    const [zoom, setZoom] = useState(100);
    const [query, setQuery] = useState(null);
    const [matches, setMatches] = useState('');
    const [draft, setDraft] = useState(null);
    const [error, setError] = useState('');

    function close() {
        // A native dialog cancel and a tap must never consume two history entries.
        if (closing.current) return;
        closing.current = true;
        onClose();
    }

    useEffect(() => {
        const controller = new AbortController();
        const { signal } = controller;
        async function open() {
            try {
                const { showPdf } = await import('./pdfViewer');
                if (signal.aborted) return;
                await showPdf(container.current, resource.previewUrl, signal, {
                    onPage: setPosition, onZoom: setZoom, onMatches: setMatches,
                    onReady: actions => { controls.current = actions; },
                });
            } catch (failure) {
                if (signal.aborted) return;
                setError(failure.name === 'PasswordException'
                    ? 'This PDF requires a password. Download it to open it in a PDF reader.'
                    : 'Could not preview this PDF. Try downloading it instead.');
            }
        }
        open();
        return () => controller.abort();
    }, [resource.previewUrl]);

    function search(value) {
        setQuery(value);
        controls.current.find(value);
    }

    function keyboard(event) {
        if (!position) return;
        if (event.key === 'Escape' && query !== null) {
            event.preventDefault();
            search(null);
        } else if (event.ctrlKey || event.metaKey) {
            switch (event.key) {
                case 'f': search(''); break;
                case '+': case '=': controls.current.step(1.25); break;
                case '-': controls.current.step(.8); break;
                case '0': controls.current.reset(); break;
                default: return;
            }
            event.preventDefault();
        }
    }

    const { page, total } = position || {};
    return <Modal title={resource.fileName || resource.title} onClose={close} onKeyDown={keyboard}
        className={styles.dialog} focusField={false}>
        <div className={styles.actions}>
            <button type="button" disabled={!position} aria-label="Search PDF" onClick={() => setQuery('')}>
                <LibraryIcon name="search" size={21} />
            </button>
            <a href={resource.downloadUrl} download={resource.fileName} aria-label="Download PDF">
                <LibraryIcon name="download" size={22} />
            </a>
        </div>
        {query !== null && <form className={styles.find} role="search" onSubmit={event => {
            event.preventDefault();
            controls.current.find(query, false);
        }}>
            <input type="search" autoFocus placeholder="Find in PDF" aria-label="Find in PDF" value={query}
                onChange={event => search(event.target.value)} />
            <output>{query && matches}</output>
            <button type="button" aria-label="Previous match" disabled={!query} onClick={() => controls.current.find(query, true)}><LibraryIcon name="up" /></button>
            <button type="submit" aria-label="Next match" disabled={!query}><LibraryIcon name="down" /></button>
            <button type="button" aria-label="Close search" onClick={() => search(null)}><LibraryIcon name="close" /></button>
        </form>}
        <div className={styles.body}>
            <div className={styles.scroller} ref={container} role="region" aria-label="PDF pages" tabIndex={0}>
                <div className="pdfViewer" />
            </div>
            {error ? <p className={styles.status} role="alert">{error}</p>
                : !position && <div className={styles.status} role="status"><span>Loading PDF…</span></div>}
        </div>
        <div className={styles.toolbar} role="group" aria-label="PDF controls">
            {position && <>
                <button type="button" aria-label="Previous page" disabled={page === 1} onClick={() => controls.current.goTo(page - 1)}><LibraryIcon name="up" /></button>
                <input aria-label="Page number" inputMode="numeric" enterKeyHint="go" value={draft ?? page}
                    onFocus={event => event.target.select()} onChange={event => setDraft(event.target.value)}
                    onKeyDown={event => { if (event.key === 'Enter') event.target.blur(); }}
                    onBlur={() => {
                        if (draft !== null) controls.current.goTo(Number(draft));
                        setDraft(null);
                    }} />
                <span>/ {total}</span>
                <button type="button" aria-label="Next page" disabled={page === total} onClick={() => controls.current.goTo(page + 1)}><LibraryIcon name="down" /></button>
                <button type="button" className={styles.zoomOut} aria-label="Zoom out" disabled={zoom <= 50} onClick={() => controls.current.step(.8)}>−</button>
                <button type="button" className={styles.fit} aria-label="Fit to width" title="Fit to width" onClick={() => controls.current.reset()}>{zoom}%</button>
                <button type="button" className={styles.zoomIn} aria-label="Zoom in" disabled={zoom >= 500} onClick={() => controls.current.step(1.25)}>+</button>
            </>}
        </div>
    </Modal>;
}
