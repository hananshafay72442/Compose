import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLocal, localMarks } from '../src/features/whiteboard/assistant/local.js';
import { placeSketch, remoteMarks } from '../src/features/whiteboard/assistant/plan.js';
import { elementBounds, selectableElements } from '../src/features/whiteboard/canvas/drawing.js';

test('whole words, common plurals and colors resolve locally', () => {
  const items = parseLocal('Please draw two BLUE trees and a house!');
  assert.deepEqual(items.map(item => item.name), ['tree', 'tree', 'house']);
  assert.equal(items[0].color, items[1].color);
  assert.equal(items[2].color, undefined);
  assert.equal(parseLocal('Draw a spaceship on a street').length, 0);
  assert.equal(parseLocal('Draw a binary search tree').length, 0);
  assert.throws(() => parseLocal('999 trees'));
});

test('sketch is one movable and undoable object under pan and zoom', () => {
  const camera = { x: 500, y: -40, zoom: 2 };
  const marks = localMarks(parseLocal('house tree sun'));
  const sketch = { ...placeSketch(marks, {camera, elements: []}, 1200, 720, 350, true), id: 4 };
  const box = elementBounds(sketch);
  assert.ok(box.left * 2 + camera.x > 80 && box.right * 2 + camera.x < 850);
  const moved = selectableElements([sketch, {tool: 'move', targets: [4], dx: 30, dy: -10}]);
  assert.equal(moved.length, 1);
  assert.equal(elementBounds(moved[0]).left, box.left + 30);
  assert.equal(selectableElements([{ ...sketch, active: false }]).length, 0);
  assert.equal(selectableElements([sketch, {tool: 'stroke-erase', targets: [4]}]).length, 0);
});

test('compact Groq instructions become native marks', () => {
  const marks = remoteMarks([['text', 5, 6, 'Start', '#333333'], ['arrow', 0, 10, 20, 30, '#123456']]);
  assert.equal(marks[0].text, 'Start');
  assert.deepEqual(marks[1].points, [{x: 0, y: 10}, {x: 20, y: 30}]);
});
