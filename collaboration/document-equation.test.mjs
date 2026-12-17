import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as Y from 'yjs';
import {newBlock,project} from './schema.mjs';
import {anchorEquation} from '../frontend/src/features/collaboration/documentEquation.js';

const id = '12234567-1234-1111-1111-111111111111';
function setup() {
  const doc = new Y.Doc(), origin = Symbol(), array = doc.getArray('blocks');
  array.push([newBlock(id,'paragraph','A ⁅a/2⁆ B')]);
  const undo = new Y.UndoManager(array,{trackedOrigins:new Set([origin])});
  const peer = new Y.Doc();
  Y.applyUpdate(peer,Y.encodeStateAsUpdate(doc));
  return {doc,array,origin,Y,undo,peer};
}

test('a peer insertion moves the equation target and survives local undo and redo',()=>{
  const live=setup();
  const apply=anchorEquation(live,id,{start:2,end:7});
  live.peer.getArray('blocks').get(0).get('text').insert(0,'Peer ');
  Y.applyUpdate(live.doc,Y.encodeStateAsUpdate(live.peer));
  const eq='\\(\\frac{x}{2}\\)';
  assert.equal(apply(eq),7+eq.length);
  Y.applyUpdate(live.peer,Y.encodeStateAsUpdate(live.doc));
  assert.equal(project(live.peer)[0].text,'Peer A '+eq+' B');
  live.undo.undo();
  assert.equal(project(live.doc)[0].text,'Peer A ⁅a/2⁆ B');
  live.undo.redo();
  assert.equal(project(live.doc)[0].text,'Peer A '+eq+' B');
});

test('concurrent replacement, deletion, and access or size limits do not overwrite a section',()=>{
  const live=setup(), range={start:2,end:7};
  assert.equal(anchorEquation({...live,readOnly:true},id,range),null);
  const apply=anchorEquation(live,id,range);
  assert.match(apply('x'.repeat(12000)),/12,000/);
  const text=live.array.get(0).get('text');
  text.insert(4,'peer');
  assert.match(apply('⁅b/2⁆'),/changed/);
  assert.equal(text.toString(),'A ⁅apeer/2⁆ B');
  live.array.delete(0,1);
  assert.match(apply('⁅b/2⁆'),/changed/);
});
