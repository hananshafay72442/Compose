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
