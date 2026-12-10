import assert from 'node:assert/strict';
import test from 'node:test';
import { saveBoardPng } from '../src/features/visual-board/saveBoardPng.js';
import { straightConnection } from '../src/features/visual-board/straightConnection.js';
import { placeWhiteboardLabels } from '../src/features/visual-board/whiteboardLabels.js';

test('the PNG exports filtered cards and their connections in either appearance', async context => {
    const text = [];
    const badges = [];
    const gradientStops = [];
    const patterns = [];
    const moves = [];
    const fills = [];
    let curves = 0;
    let clicked = false;
    const drawing = {
        measureText: value => ({ width: value.length * 7 }),
        fillText: value => text.push(value),
        scale() {}, fillRect() {}, translate() {}, beginPath() {}, arc() {}, stroke() {},
        fill() { fills.push(this.fillStyle); },
        moveTo: (...point) => moves.push(point),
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
    const canvases = [];
    globalThis.document = { createElement(tag) {
        if (tag !== 'canvas') return link;
        const element = { ...canvas };
        canvases.push(element);
        return element;
    } };
    globalThis.Image = class { async decode() {} };
    context.after(() => { delete globalThis.document; delete globalThis.Image; });
    const pin = (id, title) => ({ id, title, kind: 'note', group: 'Auth', subheading: 'Google' });
    const board = {
        pins: [{ ...pin(1, 'Google login'), body: 'First line\nLast line', color: 'mint' }, pin(2, 'Create session')],
        positions: new Map([[1, { x: -100, y: 20 }], [2, { x: 240, y: 20 }]]),
        threads: [{ pinIds: [1, 2], label: 'Starts the session and queries the account' },
            { pinIds: [1, 3], label: 'filtered out' }],
        heading: 'Auth',
        subheading: 'Google',
    };
    await saveBoardPng(board);
    assert.equal(clicked, true);
    assert.equal(link.download, 'Google.png');
    assert.ok(canvases[0].width >= 1800);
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

    moves.length = 0;
    const feltCurves = curves;
    await saveBoardPng({ ...board, appearance: 'whiteboard' });
    assert.equal(link.download, 'Google.png');
    assert.equal(curves, feltCurves, 'whiteboard uses straight segments');
    assert.deepEqual(moves.slice(0, 3), [[176, 98], [227, 102.68], [185, 102.68]]);
    assert.equal(canvases.at(-1).width, 24);
    assert.equal(patterns.length, 4);
    assert.ok(fills.includes('#cdebd7'));
    assert.ok(fills.includes('#ffdfca'));
});

test('straight connections clear pin handles and remain visible on overlapping cards', () => {
    const first = { x: 0, y: 0, height: 156 };
    const below = straightConnection(first, { x: 0, y: 250, height: 52 });
    assert.deepEqual(below.strokes[0], [{ x: 136, y: 160 }, { x: 136, y: 237 }]);
    const overlap = straightConnection(first, { x: 100, y: 0, height: 156 });
    assert.equal(overlap.foreground, true);
    assert.deepEqual(overlap.strokes[0], [{ x: 147, y: 0 }, { x: 225, y: 0 }]);
    assert.equal(straightConnection(first, { x: 136, y: 200 }, true).strokes.length, 2);
});

test('long Whiteboard labels lift above closely spaced cards and other badges', () => {
    const cards = [{ x: 0, y: 0, height: 160 }, { x: 345, y: 0, height: 190 }];
    const midpoint = { x: 309, y: 80 };
    const labels = placeWhiteboardLabels([
        { id: 1, label: 'Verify the existing account', midpoint },
        { id: 2, label: 'Look up the account record', midpoint },
        { id: 3, label: 'OK', midpoint: { x: 309, y: 130 } },
    ], cards, ({ id }) => ({ width: id === 3 ? 24 : 180, height: 22 }));
    assert.deepEqual(labels.map(({ y, lifted }) => [y, lifted]), [[-36, true], [-62, true], [100, false]]);
});
