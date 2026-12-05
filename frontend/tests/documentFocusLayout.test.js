import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../src/features/collaboration/RoomDocuments.jsx',import.meta.url),'utf8');
test('unified editor ribbon retains actions and removes undo buttons',()=>{
 const toolbar=source.slice(source.indexOf('aria-label="Document editing tools"'),source.indexOf('<div ref={formatMenu}'));
 for(const label of ['Insert','DocumentFormatTools','Share to library','Export','Review','Revision'])assert.ok(toolbar.includes(label),label);
 assert.doesNotMatch(toolbar,/name="(?:undo|redo)"/);
 assert.match(source,/collab\.redo\(\);else collab\.undo\(\)/);
 assert.match(source,/\[sidebar,setSidebar\]=useState\(false\)/);
});
