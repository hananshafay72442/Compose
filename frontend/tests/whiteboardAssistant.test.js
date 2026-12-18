import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLocal, localMarks } from '../src/features/whiteboard/assistant/local.js';
import { placeSketch, readGeneratedDrawing } from '../src/features/whiteboard/assistant/plan.js';
import { elementBounds, selectableElements } from '../src/features/whiteboard/canvas/drawing.js';

test('whole words, common plurals and colors resolve locally', () => {
  const items = parseLocal('Please draw two BLUE trees and a house!');
  assert.deepEqual(items.map(item => item.name), ['tree', 'tree', 'house']);
  assert.equal(items[0].color, items[1].color);
  assert.equal(items[2].color, undefined);
  assert.equal(parseLocal('Draw a spaceship on a street').length, 0);
  assert.equal(parseLocal('Draw a binary search tree').length, 0);
  assert.equal(parseLocal('Draw a website layout using colored rectangles').length, 0);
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

test('simple filled shapes stay local and placement keeps their fill', () => {
  const marks = localMarks(parseLocal('Draw a solid blue triangle and a circle'));
  assert.equal(marks[0].tool, 'polygon');
  assert.equal(marks[0].fill, '#3568cf');
  assert.equal(marks[1].fill, undefined);
  const sketch = placeSketch(marks, {camera: {x: 0, y: 0, zoom: 1}, elements: []}, 1200, 720, 350, true);
  assert.equal(sketch.parts[0].fill, '#3568cf');
});

test('a website sketch from the previous backend can still be placed', () => {
  const drawing = readGeneratedDrawing([
    ['rectangle', 40, 40, 560, 88, '#263966'],
    ['text', 55, 53, 'Navigation', '#263966'],
  ]);
  const sketch = placeSketch(drawing.marks, {camera: {x: 0, y: 0, zoom: 1}, elements: []}, 1200, 720, 350, false);
  assert.equal(drawing.legacy, true);
  assert.ok(Number.isFinite(sketch.parts[0].points[1].x));
  assert.equal(sketch.parts[1].text, 'Navigation');
});

test('new drawing data keeps its fills and incomplete marks get a readable error', () => {
  const shape = {
    tool: 'rectangle', color: '#263966', fill: '#DCE7FF',
    points: [{x: 40, y: 40}, {x: 560, y: 88}],
  };
  assert.deepEqual(readGeneratedDrawing([shape]), {marks: [shape], legacy: false});
  for (const shapes of [undefined, [], [{...shape, points: [undefined]}], [['line', 0, 0]]]) {
    assert.throws(() => readGeneratedDrawing(shapes), /returned unusable shapes/);
  }
});
