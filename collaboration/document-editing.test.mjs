import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as Y from 'yjs';
import {applyTextChange,mapPoint,textChange} from '../frontend/src/features/collaboration/documentText.js';
const pair=()=>{const a=new Y.Doc();a.getText('body').insert(0,'Hello team');const b=new Y.Doc();Y.applyUpdate(b,Y.encodeStateAsUpdate(a));return[a,b];};
const sync=(a,b)=>{Y.applyUpdate(a,Y.encodeStateAsUpdate(b));Y.applyUpdate(b,Y.encodeStateAsUpdate(a));};

test('simultaneous typing merges and personal undo does not remove a peer edit',()=>{
 const[a,b]=pair(),origin=Symbol('A'),undo=new Y.UndoManager(a.getText('body'),{trackedOrigins:new Set([origin])});
 a.transact(()=>applyTextChange(a.getText('body'),'Hello team','Hi Hello team'),origin);
 b.transact(()=>applyTextChange(b.getText('body'),'Hello team','Hello team!'),'B');
 sync(a,b);assert.equal(a.getText('body').toString(),'Hi Hello team!');
 undo.undo();sync(a,b);assert.equal(a.getText('body').toString(),'Hello team!');assert.equal(b.getText('body').toString(),'Hello team!');
 undo.redo();sync(a,b);assert.equal(b.getText('body').toString(),'Hi Hello team!');a.destroy();b.destroy();
});
test('composition rebases over a peer insertion before the edited word',()=>{
 const[a,b]=pair(),deltas=[];a.getText('body').observe(e=>{if(e.transaction.origin==='peer')deltas.push(e.delta);});
 b.getText('body').insert(0,'remote ');Y.applyUpdate(a,Y.encodeStateAsUpdate(b),'peer');
 a.transact(()=>applyTextChange(a.getText('body'),'Hello team','Hello crew',deltas),'local');sync(a,b);
 assert.equal(a.getText('body').toString(),'remote Hello crew');assert.equal(a.getText('body').toString(),b.getText('body').toString());a.destroy();b.destroy();
});
test('composition preserves peer insertions inside a replaced selection',()=>{
 const[a,b]=pair(),deltas=[];a.getText('body').observe(e=>{if(e.transaction.origin==='peer')deltas.push(e.delta);});
 b.getText('body').insert(8,'X');Y.applyUpdate(a,Y.encodeStateAsUpdate(b),'peer');
 a.transact(()=>applyTextChange(a.getText('body'),'Hello team','Hello crew',deltas),'local');sync(a,b);
 assert.equal(a.getText('body').toString(),'Hello crewX');assert.equal(b.getText('body').toString(),'Hello crewX');a.destroy();b.destroy();
});
test('caret mapping respects inserts, deletions and selection boundaries',()=>{
 assert.equal(mapPoint(2,[{retain:2},{insert:'abc'}]),5);
 assert.equal(mapPoint(2,[{retain:2},{insert:'abc'}],-1),2);
 assert.equal(mapPoint(5,[{retain:1},{delete:3}]),2);
 assert.deepEqual(textChange('paragraph','paraXgraph'),{start:4,remove:0,insert:'X'});
});
