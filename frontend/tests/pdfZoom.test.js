import test from 'node:test';
import assert from 'node:assert/strict';
import { attachPdfZoom } from '../src/features/library/pdfZoom.js';

function setup(t) {
    const controller = new AbortController();
    let resize, frame, percent;
    globalThis.ResizeObserver = class {
        constructor(callback) { resize = callback; }
        observe() {}
        disconnect() { resize = null; }
    };
    globalThis.requestAnimationFrame = callback => { frame = callback; return 1; };
    globalThis.cancelAnimationFrame = () => { frame = null; };
    t.after(() => {
        controller.abort();
        delete globalThis.ResizeObserver;
        delete globalThis.requestAnimationFrame;
        delete globalThis.cancelAnimationFrame;
    });
    const container = Object.assign(new EventTarget(), {
        clientWidth: 384, clientHeight: 700, offsetLeft: 0, offsetTop: 0,
        getBoundingClientRect: () => ({ left: 0, top: 56 }),
    });
    const updates = [];
    const viewer = {
        currentScale: .471,
        set currentScaleValue(value) {
            assert.equal(value, 'page-width');
            this.currentScale = .471 * container.clientWidth / 384;
        },
        updateScale(options) {
            updates.push(options);
            this.currentScale = Math.round(this.currentScale * options.scaleFactor * 100) / 100;
        },
    };
    const zoom = attachPdfZoom(viewer, container, controller.signal, value => { percent = value; });
    function touch(type, ...xs) {
        const touches = xs.map(clientX => ({ clientX, clientY: 256 }));
        const event = Object.assign(new Event(type, { cancelable: true }), { touches });
        container.dispatchEvent(event);
        return event.defaultPrevented;
    }
    return { controller, container, viewer, zoom, touch, updates,
        percent: () => percent, resize: () => resize, frame: () => frame };
}

test('PDF pinch anchors at the fingers and leaves one-finger scrolling native', t => {
    const s = setup(t);
    assert.equal(s.touch('touchstart', 120), false);
    assert.equal(s.touch('touchmove', 140), false);
    assert.equal(s.touch('touchstart', 110, 210), true);
    assert.equal(s.touch('touchmove', 90, 240), true);
    s.touch('touchmove', 70, 270);
    assert.equal(s.updates.length, 0);
    s.touch('touchend');
    assert.equal(s.updates.length, 1);
    assert.deepEqual(s.updates[0].origin, [160, 200]);
    assert.deepEqual(s.updates[0].pan, [10, 0]);
    assert.equal(s.percent(), 200);
    s.touch('touchstart', 70, 270);
    s.touch('touchmove', 110, 210);
    s.frame()();
    assert.equal(s.percent(), 100);
    s.touch('touchmove', 120, 200);
    s.controller.abort();
    assert.equal(s.frame(), null);
    assert.equal(s.resize(), null);
    assert.equal(s.touch('touchstart', 110, 210), false);
});

test('zoom is bounded, survives keyboard and orientation changes and resets to fit', t => {
    const s = setup(t);
    s.zoom.step(1.25);
    s.container.clientHeight = 420;
    s.resize()();
    assert.equal(s.updates.length, 1);
    s.container.clientWidth = 768;
    s.resize()();
    assert.equal(s.percent(), 125);
    assert.equal(s.viewer.currentScale, 1.18);
    s.zoom.step(.8);
    assert.equal(s.percent(), 100);
    s.zoom.step(12);
    assert.equal(s.percent(), 500);
    s.zoom.step(.01);
    assert.equal(s.percent(), 50);
    s.zoom.reset();
    assert.equal(s.percent(), 100);
    assert.equal(s.container.scrollLeft, 0);
    assert.ok(Math.abs(s.viewer.currentScale - .942) < 1e-6);
});
