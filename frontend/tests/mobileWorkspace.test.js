import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../src/'+path,import.meta.url),'utf8');
test('mobile document focus preserves an accessible exit and all editing controls',()=>{
 const room=read('features/rooms/RoomDetail.jsx'),css=read('features/rooms/RoomWorkspace.module.css'),doc=read('features/collaboration/RoomDocuments.jsx'),editor=read('features/collaboration/Documents.module.css');
 assert.match(room,/data-document-open=\{documentOpen\}/);
 assert.match(css,/\.workspace\[data-document-open=true\] \.mobileNav\{display:none\}/);
 assert.match(doc,/onClick=\{\(\)=>open\(0\)\}/);
 for(const command of ['Insert','Review','Share to library','Export','DocumentFormatTools'])assert.ok(doc.includes(command),command);
 assert.match(editor,/\.toolbar>\.formatRibbon\{[^}]*overflow-x:auto/);
 assert.match(editor,/\.toolbar>\.ribbonDocumentControls\{[^}]*overflow-x:auto/);
});
test('dashboard skip link and touch-friendly dialog sizing are retained',()=>{
 const shell=read('layouts/dashboard/DashboardLayout.jsx'),modal=read('components/Modal.jsx'),css=read('components/Modal.module.css');
 assert.match(shell,/href="#dashboard-main"/);
 assert.match(shell,/id="dashboard-main" tabIndex=\{-1\}/);
 assert.match(modal,/pointer: coarse/);
 assert.match(css,/\.closeButton\{width:44px;height:44px\}/);
});

test('mobile rooms use dashboard navigation with a clear exit from focused views', () => {
 const shell=read('layouts/dashboard/DashboardLayout.jsx'),layout=read('layouts/dashboard/DashboardLayout.module.css');
 const room=read('features/rooms/RoomDetail.jsx'),css=read('features/rooms/RoomWorkspace.module.css');
 const overview=read('features/rooms/MobileRoomOverview.jsx');
 assert.match(shell,/mobile && !inbox && <MobileBottomNav/);
 assert.match(layout,/:has\(\[data-mobile-room-focus\]\) > nav \{ display: none; \}/);
 assert.match(room,/view === 'chat' \|\| documentOpen \|\| meetingId/);
 assert.match(room,/Back to room overview/);
 assert.match(css,/\.workspaceBack, \.mobileNav, \.roomMemberCount \{ display: none; \}/);
 for(const view of ['announcements','deadlines','library','meeting','tools'])assert.ok(overview.includes("['"+view+"',"),view);
});

test('mobile PDF previews push a library entry and close only that entry', () => {
 const library=read('features/library/ResourceLibrary.jsx');
 const preview=read('features/library/PdfResourcePreview.jsx');
 assert.match(library,/inAppPdf = mobile \|\| .*display-mode: standalone/);
 assert.match(library,/to=\{\{ search, hash \}\} replace=\{false\} preventScrollReset\s+state=\{\{ \.\.\.state, libraryPdfId: resource\.id \}\}/);
 assert.match(library,/pdfPreview && <PdfResourcePreview .*onClose=\{\(\) => navigate\(-1\)\}/);
 assert.match(preview,/if \(closing\.current\) return;/);
 assert.match(preview,/onClose=\{close\}/);
 assert.doesNotMatch(preview,/window\.(?:open|close)\(|target="_blank"/);
});
