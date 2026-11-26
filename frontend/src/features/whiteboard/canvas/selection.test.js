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
