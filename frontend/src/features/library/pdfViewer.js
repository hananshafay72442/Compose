import { AnnotationEditorType, AnnotationMode, getDocument, GlobalWorkerOptions, version } from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { EventBus, PDFViewer } from 'pdfjs-dist/legacy/web/pdf_viewer.mjs';
import viewerStyles from 'pdfjs-dist/legacy/web/pdf_viewer.css?inline';

GlobalWorkerOptions.workerSrc = workerUrl;
const assets = import.meta.env.DEV ? '/node_modules/pdfjs-dist/' : `/assets/pdfjs-${version}/`;

export async function showPdf(container, url, signal, onPage) {
    // Keep the viewer's color scheme and theme variables out of the rest of Compose.
    const style = document.createElement('style');
    style.textContent = viewerStyles.replaceAll(':root', '.pdfViewer');
    container.append(style);
    const task = getDocument({
        url, disableRange: true, cMapUrl: assets + 'cmaps/',
        standardFontDataUrl: assets + 'standard_fonts/', wasmUrl: assets + 'wasm/',
    });
    let viewer, resize;
    signal.addEventListener('abort', () => {
        resize?.disconnect();
        viewer?.setDocument(null);
        style.remove();
        task.destroy();
    }, { once: true });

    const pdf = await task.promise;
    if (signal.aborted) return;
    const eventBus = new EventBus();
    viewer = new PDFViewer({
        container, eventBus, abortSignal: signal, removePageBorders: true,
        annotationEditorMode: AnnotationEditorType.DISABLE, annotationMode: AnnotationMode.DISABLE,
        enableAutoLinking: false, maxCanvasPixels: 4_000_000,
    });
    const fit = () => { viewer.currentScaleValue = 'page-width'; };
    const update = () => onPage({ page: viewer.currentPageNumber, total: pdf.numPages });
    eventBus.on('pagesinit', () => {
        fit();
        resize = new ResizeObserver(fit);
        resize.observe(container);
    });
    eventBus.on('pagechanging', update);
    viewer.setDocument(pdf);
    // Let the first page appear while PDF.js prepares the remaining pages.
    viewer.onePageRendered.then(() => { if (!signal.aborted) update(); });
    await viewer.pagesPromise;
}
