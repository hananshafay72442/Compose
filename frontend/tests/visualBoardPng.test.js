import assert from 'node:assert/strict';
import test from 'node:test';
import { saveBoardPng } from '../src/features/visual-board/saveBoardPng.js';

test('the PNG contains the filtered cards and threads between those cards', async context => {
    const text = [];
    let curves = 0;
    let clicked = false;
    const drawing = {
        measureText: value => ({ width: value.length * 7 }),
        fillText: value => text.push(value),
        scale() {}, fillRect() {}, translate() {}, beginPath() {}, moveTo() {}, arc() {}, fill() {}, stroke() {},
        quadraticCurveTo() { curves += 1; },
    };
    const canvas = {
        getContext: () => drawing,
        toBlob(callback, type) {
            assert.equal(type, 'image/png');
            callback(new Blob([], { type }));
        },
    };
    const link = { click() { clicked = true; } };
    globalThis.document = { createElement: tag => tag === 'canvas' ? canvas : link };
    context.after(() => { delete globalThis.document; });
    const pin = (id, title) => ({ id, title, kind: 'note', group: 'Auth', subheading: 'Google' });
    await saveBoardPng({
        pins: [{ ...pin(1, 'Google login'), body: 'First line\nLast line' }, pin(2, 'Create session')],
        positions: new Map([[1, { x: -100, y: 20 }], [2, { x: 240, y: 20 }]]),
        threads: [{ pinIds: [1, 2], label: 'starts' }, { pinIds: [1, 3], label: 'filtered out' }],
        heading: 'Auth',
        subheading: 'Google',
    });
    assert.equal(clicked, true);
    assert.match(link.download, /\.png$/);
    assert.ok(canvas.width >= 1800);
    assert.equal(curves, 1);
    for (const line of ['Auth', 'Google', 'Google login', 'Last line', 'Create session', 'starts']) {
        assert.ok(text.includes(line), line);
    }
    assert.ok(!text.includes('filtered out'));
});
