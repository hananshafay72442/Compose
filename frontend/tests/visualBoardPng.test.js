import assert from 'node:assert/strict';
import test from 'node:test';
import { saveBoardPng } from '../src/features/visual-board/saveBoardPng.js';

test('the PNG contains the filtered cards and threads between those cards', async context => {
    const text = [];
    const badges = [];
    const gradientStops = [];
    const patterns = [];
    let curves = 0;
    let clicked = false;
    const drawing = {
        measureText: value => ({ width: value.length * 7 }),
        fillText: value => text.push(value),
        scale() {}, fillRect() {}, translate() {}, beginPath() {}, moveTo() {}, arc() {}, fill() {}, stroke() {},
        lineTo() {}, save() {}, restore() {},
        createRadialGradient: () => ({ addColorStop: (...stop) => gradientStops.push(stop) }),
        createPattern: (image, repeat) => patterns.push([image.src, repeat]),
        roundRect: (...rect) => badges.push(rect),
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
    globalThis.Image = class { async decode() {} };
    context.after(() => { delete globalThis.document; delete globalThis.Image; });
    const pin = (id, title) => ({ id, title, kind: 'note', group: 'Auth', subheading: 'Google' });
    const board = {
        pins: [{ ...pin(1, 'Google login'), body: 'First line\nLast line' }, pin(2, 'Create session')],
        positions: new Map([[1, { x: -100, y: 20 }], [2, { x: 240, y: 20 }]]),
        threads: [{ pinIds: [1, 2], label: 'Starts the session and queries the account' },
            { pinIds: [1, 3], label: 'filtered out' }],
        heading: 'Auth',
        subheading: 'Google',
    };
    await saveBoardPng(board);
    assert.equal(clicked, true);
    assert.equal(link.download, 'Google.png');
    assert.ok(canvas.width >= 1800);
    assert.equal(curves, 1);
    assert.deepEqual(gradientStops, [[0, '#294b39'], [.78, '#152f24']]);
    assert.match(patterns[0][0], /felt\.png$/);
    assert.equal(patterns[0][1], 'repeat');
    assert.equal(badges.length, 1);
    const [, labelY, , labelHeight] = badges[0];
    assert.ok(labelY + labelHeight < 20, 'a long label is placed above the cards');
    for (const line of ['Auth', 'Google', 'Google login', 'Last line', 'Create session', 'Starts the session and queries the account']) {
        assert.ok(text.includes(line), line);
    }
    assert.equal(text.at(-1), 'Starts the session and queries the account');
    assert.ok(!text.includes('filtered out'));

    await saveBoardPng({ ...board, heading: 'Auth / Sessions', subheading: '' });
    assert.equal(link.download, 'Auth - Sessions.png');
    await saveBoardPng({ ...board, heading: '', subheading: '' });
    assert.equal(link.download, 'compose-visual-board.png');
});
