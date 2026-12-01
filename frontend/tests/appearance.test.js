import test from 'node:test';
import assert from 'node:assert/strict';
import { changeAppearance, useLightweightAppearance } from '../src/components/appearance.js';

function environment({ touch = true, reduced = false, memory = 8, cores = 8, saveData = false } = {}) {
    const classes = new Set(), frames = new Map(), storage = new Map();
    let frame = 0, captures = 0, animations = 0;
    const root = { dataset: {}, classList: { add: (...names) => names.forEach(n => classes.add(n)), remove: (...names) => names.forEach(n => classes.delete(n)), contains: n => classes.has(n) }, style: { setProperty() {}, removeProperty() {} } };
    globalThis.document = { documentElement: root, startViewTransition() { captures++; throw Error('Simulated unsupported capture'); } };
    globalThis.window = { matchMedia: query => ({ matches: query.includes('reduced-motion') ? reduced : touch }) };
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { deviceMemory: memory, hardwareConcurrency: cores, connection: { saveData } } });
    globalThis.localStorage = { setItem: (key, value) => storage.set(key, value) };
    globalThis.requestAnimationFrame = cb => { frames.set(++frame, cb); return frame; };
    globalThis.cancelAnimationFrame = id => frames.delete(id);
    globalThis.innerWidth = 390; globalThis.innerHeight = 844;
    const control = { querySelector: () => ({ animate: () => animations++ }), getBoundingClientRect: () => ({ left: 320, top: 740, width: 44, height: 44 }) };
    return { root, control, storage, classes, captures: () => captures, animations: () => animations,
        paint() { const batch = [...frames.values()]; frames.clear(); batch.forEach(cb => cb()); } };
}

test('touch appearance changes avoid page captures and rapid choices keep the last value', () => {
    const env = environment();
    const selections = [];
    changeAppearance(env.control, 'theme', 'dark', v => selections.push(v));
    assert.equal(env.root.dataset.theme, 'dark');
    assert.ok(env.classes.has('theme-changing'));
    env.paint();
    changeAppearance(env.control, 'palette', 'green', v => selections.push(v));
    changeAppearance(env.control, 'palette', 'cobalt', v => selections.push(v));
    env.paint(); assert.ok(env.classes.has('theme-changing'));
    env.paint(); assert.equal(env.classes.has('theme-changing'), false);
    assert.equal(env.captures(), 0); assert.equal(env.animations(), 3);
    assert.equal(env.root.dataset.palette, 'cobalt');
    assert.equal(env.storage.get('compose-palette'), 'cobalt');
    assert.deepEqual(selections, ['dark', 'green', 'cobalt']);
});

test('limited hardware and data-saving hints choose the lightweight path even without touch', () => {
    for (const hints of [{ memory: 4 }, { cores: 4 }, { saveData: true }]) {
        environment({ touch: false, ...hints }); assert.equal(useLightweightAppearance(), true);
    }
    environment({ touch: false }); assert.equal(useLightweightAppearance(), false);
});

test('reduced motion skips all appearance effects and blocked storage does not block changes', () => {
    const env = environment({ reduced: true });
    globalThis.localStorage.setItem = () => { throw Error('Storage unavailable'); };
    changeAppearance(env.control, 'theme', 'dark', () => {});
    assert.equal(env.root.dataset.theme, 'dark');
    assert.equal(env.captures(), 0); assert.equal(env.animations(), 0);
    env.paint(); env.paint(); assert.equal(env.classes.size, 0);
});

test('failed desktop capture cleans up and applies the chosen theme', () => {
    const env = environment({ touch: false });
    changeAppearance(env.control, 'theme', 'dark', () => {});
    assert.equal(env.captures(), 1); assert.equal(env.root.dataset.theme, 'dark');
    assert.equal(env.classes.has('theme-rippling'), false);
    env.paint(); env.paint(); assert.equal(env.classes.size, 0);
});
