import { test } from 'node:test';
import assert from 'node:assert/strict';
import { selectInArea, selectableElements } from './drawing.js';

const line = (id, x, y, active = true) => ({
  id, active, tool: 'line', strokeWidth: 2, points: [{x,y}, {x:x+10,y:y+10}],
});
const elements = [line(1, 10, 10), line(2, 40, 40), line(3, 100, 100),
  line(4, 20, 20, false), line(5, 30, 30), {id:6, tool:'stroke-erase', targets:[5], points:[]},
  {...line(7, 15, 15), tool:'eraser'}];
test('marquee selects multiple intersecting objects and ignores hidden strokes', () => {
  assert.deepEqual(selectInArea(elements, {x:0,y:0}, {x:55,y:55}).map(item=>item.id), [1,2]);
  assert.deepEqual(selectInArea(elements, {x:55,y:55}, {x:0,y:0}).map(item=>item.id), [1,2]);
  assert.deepEqual(selectableElements(elements).map(item=>item.id), [1,2,3]);
});
test('a rectangle crossing the edge of a drawing selects it', () => {
  assert.deepEqual(selectInArea(elements, {x:18,y:18}, {x:25,y:25}).map(item=>item.id), [1]);
});

test('moves accumulate, undo restores placement and selection follows moved objects', () => {
  const drawing = line(1, 10, 10);
  const move = {id:2,tool:'move',targets:[1],dx:100,dy:-10};
  assert.deepEqual(selectInArea([drawing,move],{x:105,y:-5},{x:125,y:15}).map(item=>item.id),[1]);
  assert.equal(selectInArea([drawing,move],{x:0,y:0},{x:30,y:30}).length,0);
  assert.deepEqual(selectInArea([drawing,{...move,active:false}],{x:0,y:0},{x:30,y:30}).map(item=>item.id),[1]);
  const moved = selectableElements([drawing,move,{...move,id:3,dx:-40,dy:20}])[0];
  assert.deepEqual(moved.offset,{x:60,y:10});
});

test('partial erasing stays attached through later moves and does not erase future objects', () => {
  const drawing = line(1,10,10);
  const move = {id:2,tool:'move',targets:[1],dx:100,dy:0};
  const eraser = {...line(3,115,15),tool:'eraser'};
  const objects = selectableElements([drawing,move,eraser,line(4,115,15),{...move,id:5,dx:50,dy:0}]);
  assert.equal(objects[0].masks.length,1);
  assert.deepEqual(objects[0].masks[0].x,-100);
  assert.deepEqual(objects[0].offset,{x:150,y:0});
  assert.equal(objects[1].masks.length,0);
});
