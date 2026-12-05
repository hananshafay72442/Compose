import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('all room tools have compact local WebP thumbnail assets',()=>{
  for(const id of ['pulse','visual-board','board','videos','tasks']){
    const data=readFileSync(new URL('../public/room-tools/'+id+'.webp',import.meta.url));
    assert.equal(data.toString('ascii',0,4),'RIFF');
    assert.equal(data.toString('ascii',8,12),'WEBP');
    assert.ok(data.length<16000);
  }
});
