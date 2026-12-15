import { useEffect, useRef, useState } from 'react';
import { useLoaderData } from 'react-router';
import { Document, Page, pdfjs } from 'react-pdf';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import 'react-pdf/dist/Page/TextLayer.css';
import LibraryIcon, { ResourcePicture } from './LibraryIcon';
import styles from './PdfReader.module.css';

// Only browsers without native PDF viewing load this route and its local worker.
pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export default function PdfReader() {
    const resource = useLoaderData();
    const viewport = useRef(null);
    const [width, setWidth] = useState(0);
    const [page, setPage] = useState(1);
    const [count, setCount] = useState(0);
    const [zoom, setZoom] = useState(1);

    useEffect(() => {
        document.title = resource.title + ' · Compose';
        const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
        observer.observe(viewport.current);
        return () => observer.disconnect();
    }, [resource.title]);

    function goTo(number) {
        if (!Number.isInteger(number) || number < 1 || number > count) return;
        setPage(number);
        viewport.current.scrollTo(0, 0);
    }

    const pageWidth = Math.round(Math.min(width, 960) * zoom);
    return <main className={styles.reader}>
        <header className={styles.bar}>
            <div className={styles.title}><ResourcePicture resource={resource} /><h1 title={resource.title}>{resource.title}</h1></div>
            {count > 0 && <div className={styles.controls}>
                <button aria-label="Previous page" disabled={page === 1} onClick={() => goTo(page - 1)}><LibraryIcon name="chevron" className={styles.previous} /></button>
                <form key={page} onSubmit={event => { event.preventDefault(); goTo(Number(event.currentTarget.elements.page.value)); }}>
                    <input name="page" type="number" min={1} max={count} defaultValue={page} aria-label="Page number" required
                        onBlur={event => { event.target.value = page; }} />
                    <span aria-live="polite">/ {count}</span>
                </form>
                <button aria-label="Next page" disabled={page === count} onClick={() => goTo(page + 1)}><LibraryIcon name="chevron" /></button>
                <button aria-label="Zoom out" disabled={zoom <= 0.5} onClick={() => setZoom(zoom - 0.25)}>−</button>
                <button className={styles.scale} aria-label="Fit to width" onClick={() => setZoom(1)}>{zoom * 100}%</button>
                <button aria-label="Zoom in" disabled={zoom >= 3} onClick={() => setZoom(zoom + 0.25)}>+</button>
            </div>}
            <a href={resource.downloadUrl} aria-label="Download PDF"><LibraryIcon name="download" />Download</a>
        </header>
        <div className={styles.viewport} ref={viewport} tabIndex={0} role="region" aria-label="PDF pages">
            <Document file={resource.previewUrl} onLoadSuccess={pdf => setCount(pdf.numPages)}
                loading={<p role="status">Opening PDF…</p>}
                error={<p role="alert">This PDF couldn’t open. Try reloading the tab or download a copy.</p>}>
                {pageWidth > 0 && <Page key={page} pageNumber={page} width={pageWidth} className={styles.page}
                    devicePixelRatio={Math.min(window.devicePixelRatio, 2, 2200 / pageWidth)}
                    renderAnnotationLayer={false} loading={<p role="status">Loading page {page}…</p>} />}
            </Document>
        </div>
    </main>;
}
