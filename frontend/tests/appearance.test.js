import test from 'node:test';
import assert from 'node:assert/strict';
import { changeAppearance } from '../src/components/appearance.js';

function environment({ reduced = false, unsupported = false, broken = false } = {}) {
    const classes = new Set(), frames = new Map(), storage = new Map(), properties = new Map();
    const transitions = [], timers = [];
    let frame = 0;
    const root = { dataset: {}, classList: { add: (...names) => names.forEach(n => classes.add(n)), remove: (...names) => names.forEach(n => classes.delete(n)), contains: n => classes.has(n) }, style: { setProperty: (k, v) => properties.set(k, v), removeProperty: k => properties.delete(k) } };
    globalThis.document = { documentElement: root, startViewTransition: unsupported ? undefined : update => {
        if (broken) throw Error('Capture unavailable');
        update();
        let finish, fail;
        const finished = new Promise((resolve, reject) => { finish = resolve; fail = reject; });
        transitions.push({ finish, fail });
        return { ready: Promise.resolve(), finished };
    } };
    // Model a touch phone with limited hardware: it must keep the full ripple.
    globalThis.window = { matchMedia: query => ({ matches: query.includes('reduced-motion') ? reduced : true }) };
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { deviceMemory: 4, hardwareConcurrency: 4 } });
    globalThis.localStorage = { setItem: (key, value) => storage.set(key, value) };
    globalThis.requestAnimationFrame = cb => { frames.set(++frame, cb); return frame; };
    globalThis.cancelAnimationFrame = id => frames.delete(id);
    globalThis.setTimeout = cb => timers.push(cb);
    globalThis.innerWidth = 390; globalThis.innerHeight = 844;
    const control = { getBoundingClientRect: () => ({ left: 320, top: 740, width: 44, height: 44 }) };
    return { root, control, storage, classes, properties, transitions,
        paint() { const batch = [...frames.values()]; frames.clear(); batch.forEach(cb => cb()); },
        expire() { timers.splice(0).forEach(cb => cb()); } };
}

test('touch phones keep the full-screen circular transition and clean up after completion', async () => {
    const env = environment();
    changeAppearance(env.control, 'theme', 'dark', () => {});
    assert.equal(env.transitions.length, 1);
    assert.equal(env.root.dataset.theme, 'dark');
    assert.ok(env.classes.has('theme-rippling')); assert.ok(env.classes.has('palette-rippling'));
    assert.ok(env.classes.has('theme-changing'));
    assert.equal(env.properties.get('--theme-ripple-origin'), '342px 762px');
    assert.ok(Number(env.properties.get('--theme-wave-scale')) > 1);
    env.transitions[0].finish(); await Promise.resolve();
    assert.equal(env.classes.size, 0); assert.equal(env.properties.size, 0);
});

test('rapid choices coalesce per setting and preserve the final theme and palette', async () => {
    const env = environment();
    changeAppearance(env.control, 'theme', 'dark', () => {});
    changeAppearance(env.control, 'palette', 'green', () => {});
    changeAppearance(env.control, 'palette', 'cobalt', () => {});
    changeAppearance(env.control, 'theme', 'light', () => {});
    assert.equal(env.transitions.length, 1);
    env.transitions[0].finish(); await Promise.resolve();
    assert.equal(env.root.dataset.palette, 'cobalt');
    env.transitions[1].finish(); await Promise.resolve();
    assert.equal(env.root.dataset.theme, 'light');
    env.transitions[2].finish(); await Promise.resolve();
    assert.equal(env.classes.size, 0);
    assert.equal(env.storage.get('compose-palette'), 'cobalt');
    assert.equal(env.storage.get('compose-theme'), 'light');
});

test('reduced motion skips effects and blocked storage does not prevent switching', () => {
    const env = environment({ reduced: true });
    globalThis.localStorage.setItem = () => { throw Error('Storage unavailable'); };
    changeAppearance(env.control, 'theme', 'dark', () => {});
    assert.equal(env.root.dataset.theme, 'dark'); assert.equal(env.transitions.length, 0);
    env.paint(); env.paint(); assert.equal(env.classes.size, 0);
});

test('unavailable captures retain an expanding full-screen wave and recover cleanly', () => {
    for (const options of [{ unsupported: true }, { broken: true }]) {
        const env = environment(options);
        changeAppearance(env.control, 'theme', 'dark', () => {});
        assert.equal(env.root.dataset.theme, 'dark');
        assert.ok(env.classes.has('theme-wave-fallback'));
        env.expire(); assert.equal(env.classes.size, 0); assert.equal(env.properties.size, 0);
    }
});

test('interrupted transitions release the lock and keep the requested appearance', async () => {
    const env = environment();
    changeAppearance(env.control, 'theme', 'dark', () => {});
    env.transitions[0].fail(Error('Interrupted')); await Promise.resolve();
    assert.equal(env.classes.size, 0); assert.equal(env.root.dataset.theme, 'dark');
});
