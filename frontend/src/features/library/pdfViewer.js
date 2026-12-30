import { AnnotationEditorType, AnnotationMode, getDocument, GlobalWorkerOptions, version } from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { EventBus, FindState, PDFFindController, PDFLinkService, PDFViewer } from 'pdfjs-dist/legacy/web/pdf_viewer.mjs';
import { attachPdfZoom } from './pdfZoom';
import viewerStyles from 'pdfjs-dist/legacy/web/pdf_viewer.css?inline';

GlobalWorkerOptions.workerSrc = workerUrl;
const assets = import.meta.env.DEV ? '/node_modules/pdfjs-dist/' : `/assets/pdfjs-${version}/`;

export async function showPdf(container, url, signal, { onPage, onZoom, onMatches, onReady }) {
    // Keep the viewer's color scheme and theme variables out of the rest of Compose.
    const style = document.createElement('style');
    style.textContent = viewerStyles.replaceAll(':root', '.pdfViewer');
    container.append(style);
    const task = getDocument({
        url, disableRange: true, cMapUrl: assets + 'cmaps/',
        standardFontDataUrl: assets + 'standard_fonts/', wasmUrl: assets + 'wasm/',
    });
    let viewer;
    signal.addEventListener('abort', () => {
        viewer?.setDocument(null);
        style.remove();
        task.destroy();
    }, { once: true });

    const pdf = await task.promise;
    if (signal.aborted) return;
    const eventBus = new EventBus();
    const linkService = new PDFLinkService({ eventBus });
    const findController = new PDFFindController({ eventBus, linkService });
    viewer = new PDFViewer({
        linkService, findController,
        container, eventBus, abortSignal: signal, removePageBorders: true,
        annotationEditorMode: AnnotationEditorType.DISABLE, annotationMode: AnnotationMode.DISABLE,
        enableAutoLinking: false, maxCanvasPixels: 4_000_000,
    });
    linkService.setViewer(viewer);
    linkService.setDocument(pdf);
    eventBus.on('pagesinit', () => { viewer.currentScaleValue = 'page-width'; });
    function matches({ state, matchesCount }) {
        onMatches(state === FindState.PENDING ? '…' : matchesCount.total
            ? `${matchesCount.current}/${matchesCount.total}` : '0');
    }
    eventBus.on('updatefindcontrolstate', matches);
    eventBus.on('updatefindmatchescount', matches);
    viewer.setDocument(pdf);
    // Page position events can fire during layout, before any pixels are visible.
    // Also observe initialization failures without waiting for every page on success.
    await Promise.all([viewer.pagesPromise, viewer.onePageRendered.then(() => {
        if (signal.aborted) return;
        const zoom = attachPdfZoom(viewer, container, signal, onZoom);
        const update = () => onPage({ page: viewer.currentPageNumber, total: pdf.numPages });
        eventBus.on('pagechanging', update);
        onReady({
            ...zoom,
            goTo(page) {
                if (Number.isInteger(page) && page > 0 && page <= pdf.numPages) viewer.currentPageNumber = page;
            },
            find(query, previous) {
                if (!query) eventBus.dispatch('findbarclose', {});
                else eventBus.dispatch('find', {
                    query, type: previous === undefined ? '' : 'again', findPrevious: previous, highlightAll: true,
                });
            },
        });
        update();
    })]);
}
