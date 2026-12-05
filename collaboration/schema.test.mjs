import test from 'node:test';
import assert from 'node:assert/strict';
import * as Y from 'yjs';
import {newBlock,project} from './schema.mjs';

test('concurrent edits in the same passage merge and persist',()=>{
    const seed=new Y.Doc(),a=new Y.Doc(),b=new Y.Doc();
    seed.getArray('blocks').push([newBlock('00000000-0000-4000-8000-000000000001','paragraph','Shared')]);
    const initial=Y.encodeStateAsUpdate(seed);
    Y.applyUpdate(a,initial);Y.applyUpdate(b,initial);
    a.getArray('blocks').get(0).get('text').insert(0,'Our ');
    b.getArray('blocks').get(0).get('text').insert(6,' work');
    const au=Y.encodeStateAsUpdate(a),bu=Y.encodeStateAsUpdate(b);
    Y.applyUpdate(a,bu);Y.applyUpdate(b,au);
    assert.equal(project(a)[0].text,'Our Shared work');
    assert.deepEqual(project(a),project(b));
    const reloaded=new Y.Doc();
    Y.applyUpdate(reloaded,Y.encodeStateAsUpdate(a));
    assert.deepEqual(project(reloaded),project(a));
    for(const d of [seed,a,b,reloaded])d.destroy();
});

test('formatting and alignment survive projection and reload',()=>{
 const doc=new Y.Doc();const id='00000000-0000-4000-8000-000000000001';
 doc.getArray('blocks').push([newBlock(id,'paragraph','Hello world')]);
 const block=doc.getArray('blocks').get(0);block.get('text').format(0,5,{bold:true,underline:true});block.set('align','justify');
 const expected={id,kind:'paragraph',text:'Hello world',runs:[{text:'Hello',bold:true,underline:true},{text:' world'}],align:'justify'};
 assert.deepEqual(project(doc),[expected]);const other=new Y.Doc();Y.applyUpdate(other,Y.encodeStateAsUpdate(doc));assert.deepEqual(project(other),[expected]);
 const restored=new Y.Doc();restored.getArray('blocks').push([newBlock(id,expected.kind,expected.text,expected.runs,expected.align)]);assert.deepEqual(project(restored),[expected]);
 block.get('text').format(0,5,{bold:null,underline:null});assert.deepEqual(project(doc),[{id,kind:'paragraph',text:'Hello world',align:'justify'}]);
 block.get('text').format(0,1,{unsafe:'html'});assert.throws(()=>project(doc),/Invalid text mark/);
 for(const d of [doc,other,restored])d.destroy();
});

test('font size and color round-trip through Yjs projection and checkpoints',()=>{
 const doc=new Y.Doc(),id='00000000-0000-4000-8000-000000000001';
 doc.getArray('blocks').push([newBlock(id,'paragraph','Red plain')]);
 const text=doc.getArray('blocks').get(0).get('text');text.format(0,3,{fontSize:24,color:'#d32f2f'});
 const expected={id,kind:'paragraph',text:'Red plain',runs:[{text:'Red',fontSize:24,color:'#d32f2f'},{text:' plain'}]};
 assert.deepEqual(project(doc),[expected]);
 const restored=new Y.Doc();restored.getArray('blocks').push([newBlock(id,expected.kind,expected.text,expected.runs)]);assert.deepEqual(project(restored),[expected]);
 text.format(0,3,{fontSize:null,color:null});assert.deepEqual(project(doc),[{id,kind:'paragraph',text:'Red plain'}]);
 text.format(0,1,{fontSize:1000});assert.throws(()=>project(doc),/Invalid text mark/);
 doc.destroy();restored.destroy();
});

test('highlight survives checkpoint restoration and removal without changing text color',()=>{
 const doc=new Y.Doc(),id='00000000-0000-4000-8000-000000000001';
 doc.getArray('blocks').push([newBlock(id,'paragraph','Important text')]);
 const text=doc.getArray('blocks').get(0).get('text');text.format(0,9,{highlight:'#ffff00',color:'#2458c7'});
 const expected={id,kind:'paragraph',text:'Important text',runs:[{text:'Important',color:'#2458c7',highlight:'#ffff00'},{text:' text'}]};
 assert.deepEqual(project(doc),[expected]);
 const restored=new Y.Doc();restored.getArray('blocks').push([newBlock(id,expected.kind,expected.text,expected.runs)]);assert.deepEqual(project(restored),[expected]);
 text.format(0,9,{highlight:null});assert.deepEqual(project(doc),[{...expected,runs:[{text:'Important',color:'#2458c7'},{text:' text'}]}]);
 text.format(0,1,{highlight:'invalid'});assert.throws(()=>project(doc),/Invalid text mark/);
 doc.destroy();restored.destroy();
});

test('disconnected edits converge with a saved peer and survive reload without duplicate text',()=>{
 const id='00000000-0000-4000-8000-000000000001';
 const server=new Y.Doc(),a=new Y.Doc(),b=new Y.Doc(),reloaded=new Y.Doc();
 try{
  server.getArray('blocks').push([newBlock(id,'paragraph','Shared')]);
  const initial=Y.encodeStateAsUpdate(server);
  Y.applyUpdate(a,initial);Y.applyUpdate(b,initial);
  a.getArray('blocks').get(0).get('text').insert(0,'Offline ');
  b.getArray('blocks').get(0).get('text').insert(6,' peer');
  Y.applyUpdate(server,Y.encodeStateAsUpdate(b));
  const persisted=Y.encodeStateAsUpdate(server);
  Y.applyUpdate(reloaded,persisted);
  const reconnect=Y.encodeStateAsUpdate(a,Y.encodeStateVector(reloaded));
  Y.applyUpdate(reloaded,reconnect);Y.applyUpdate(reloaded,reconnect);
  const merged=Y.encodeStateAsUpdate(reloaded);
  Y.applyUpdate(a,merged);Y.applyUpdate(b,merged);
  assert.equal(project(reloaded)[0].text,'Offline Shared peer');
  assert.deepEqual(project(a),project(b));assert.deepEqual(project(a),project(reloaded));
 }finally{for(const doc of [server,a,b,reloaded])doc.destroy();}
});
