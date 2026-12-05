import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('all five tools use complete lightweight local vector illustrations',()=>{
 const source=readFileSync(new URL('../src/features/rooms/RoomDetail.jsx',import.meta.url),'utf8');
 assert.ok(source.includes('/room-tools/${id}.svg'));
 for(const id of ['pulse','visual-board','board','videos','tasks']){
  const svg=readFileSync(new URL('../public/room-tools/'+id+'.svg',import.meta.url),'utf8');
  assert.match(svg,/viewBox="0 0 480 270"/);
  assert.match(svg,/<\/svg>$/);
  assert.ok((svg.match(/<(?:rect|circle|path|text)\b/g)||[]).length>=25);
  assert.ok(svg.length<24000);
  assert.doesNotMatch(svg,/<script|<image|<foreignObject/i);
 }
});
