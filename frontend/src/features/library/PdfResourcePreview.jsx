import { useEffect, useRef, useState } from 'react';
import Modal from '../../components/Modal';
import LibraryIcon from './LibraryIcon';
import styles from './PdfResourcePreview.module.css';

export default function PdfResourcePreview({ resource, onClose }) {
    const container = useRef(null);
    const closing = useRef(false);
    const [position, setPosition] = useState(null);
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
                await showPdf(container.current, resource.previewUrl, signal, setPosition);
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

    return <Modal title={resource.fileName || resource.title} onClose={close} className={styles.dialog} focusField={false}>
        <a className={styles.download} href={resource.downloadUrl} download={resource.fileName} aria-label="Download PDF">
            <LibraryIcon name="download" size={22} />
        </a>
        <div className={styles.body}>
            <div className={styles.scroller} ref={container} role="region" aria-label="PDF pages" tabIndex={0}>
                <div className="pdfViewer" />
            </div>
            {error ? <p className={styles.status} role="alert">{error}</p>
                : position ? <span className={styles.page}>{position.page} / {position.total}</span>
                : <p className={styles.status} role="status">Loading PDF…</p>}
        </div>
    </Modal>;
}
