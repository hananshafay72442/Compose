import test from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';
import { changeAppearance } from '../src/components/appearance.js';

function environment({ reduced = false, unsupported = false, broken = false } = {}) {
    const classes = new Set(), frames = new Map(), storage = new Map(), properties = new Map();
    const transitions = [], timers = [], sheets = new Set(), animations = [];
    let frame = 0;
    const root = { dataset: {}, classList: { add: (...names) => names.forEach(n => classes.add(n)), remove: (...names) => names.forEach(n => classes.delete(n)), contains: n => classes.has(n) }, style: { setProperty: (k, v) => properties.set(k, v), removeProperty: k => properties.delete(k) } };
    const mobileThemeColor = { content: '#ffffff' };
    globalThis.document = { documentElement: root,
        querySelector: selector => selector === '[data-mobile-theme-color]' ? mobileThemeColor : null,
        createElement: () => ({ textContent: '', remove() { sheets.delete(this); } }),
        head: { append: sheet => sheets.add(sheet) },
        getAnimations: () => animations,
 startViewTransition: unsupported ? undefined : update => {
        if (broken) throw Error('Capture unavailable');
        update();
        let finish, fail;
        const finished = new Promise((resolve, reject) => { finish = resolve; fail = reject; });
        transitions.push({ finish, fail });
        return { ready: Promise.resolve(), finished };
    } };
    // Model a touch phone with limited hardware: it must keep the full ripple.
    globalThis.window = { matchMedia: query => ({ matches: query.includes('reduced-motion') ? reduced : true }) };
    globalThis.getComputedStyle = () => ({
        getPropertyValue: property => property === '--surface'
            ? (root.dataset.theme === 'dark' ? '#23262d' : '#ffffff') : '',
    });
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { deviceMemory: 4, hardwareConcurrency: 4 } });
    globalThis.localStorage = { setItem: (key, value) => storage.set(key, value) };
    globalThis.requestAnimationFrame = cb => { frames.set(++frame, cb); return frame; };
    globalThis.cancelAnimationFrame = id => frames.delete(id);
    globalThis.setTimeout = cb => timers.push(cb);
    globalThis.innerWidth = 390; globalThis.innerHeight = 844;
    const control = { getBoundingClientRect: () => ({ left: 320, top: 740, width: 44, height: 44 }) };
    return { root, control, storage, classes, properties, transitions, sheets, animations, mobileThemeColor,
        paint() { const batch = [...frames.values()]; frames.clear(); batch.forEach(cb => cb()); },
        expire() { timers.splice(0).forEach(cb => cb()); } };
}

test('touch phones keep the full-screen circular transition and clean up after completion', async () => {
    const env = environment();
    changeAppearance(env.control, 'theme', 'dark', () => {});
    assert.equal(env.transitions.length, 1);
    assert.equal(env.root.dataset.theme, 'dark');
    assert.equal(env.mobileThemeColor.content, '#23262d');
    assert.ok(env.classes.has('theme-rippling')); assert.ok(env.classes.has('palette-rippling'));
    assert.ok(!env.classes.has('theme-changing'));
    const [sheet] = env.sheets;
    assert.match(sheet.textContent, /:root::view-transition/);
    assert.match(sheet.textContent, /--theme-ripple-origin: 342px 762px/);
    assert.match(sheet.textContent, /--theme-ripple-duration: 560ms/);
    assert.equal(env.properties.size, 0, 'geometry must not invalidate inherited page styles');
    env.transitions[0].finish(); await Promise.resolve();
    assert.equal(env.classes.size, 0); assert.equal(env.properties.size, 0); assert.equal(env.sheets.size, 0);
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
    assert.equal(env.mobileThemeColor.content, '#ffffff');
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
        env.expire(); assert.equal(env.classes.size, 0); assert.equal(env.properties.size, 0); assert.equal(env.sheets.size, 0);
    }
});

test('interrupted transitions release the lock and keep the requested appearance', async () => {
    const env = environment();
    changeAppearance(env.control, 'theme', 'dark', () => {});
    env.transitions[0].fail(Error('Interrupted')); await Promise.resolve();
    assert.equal(env.classes.size, 0); assert.equal(env.root.dataset.theme, 'dark');
});


test('only running decorations pause; transitions finish and existing pauses survive cleanup', async () => {
    const env = environment();
    globalThis.CSSTransition = class { finish() { this.finished = true; } };
    const decoration = { playState: 'running', pause() { this.playState = 'paused'; }, play() { this.playState = 'running'; } };
    const alreadyPaused = { playState: 'paused', play() { assert.fail('pre-existing pause must survive'); } };
    const transition = new CSSTransition();
    env.animations.push(decoration, alreadyPaused, transition);
    changeAppearance(env.control, 'palette', 'green', () => {});
    assert.equal(decoration.playState, 'paused');
    assert.equal(transition.finished, true);
    assert.match([...env.sheets][0].textContent, /--theme-ripple-duration: 680ms/);
    env.transitions[0].finish(); await Promise.resolve();
    assert.equal(decoration.playState, 'running');
    assert.equal(alreadyPaused.playState, 'paused');
    assert.equal(env.sheets.size, 0);
});

test('queued no-op choices do not capture again or strand a different setting', async () => {
    const env = environment();
    changeAppearance(env.control, 'theme', 'dark', () => {});
    changeAppearance(env.control, 'theme', 'dark', () => {});
    changeAppearance(env.control, 'palette', 'green', () => {});
    env.transitions[0].finish(); await Promise.resolve();
    assert.equal(env.transitions.length, 2);
    assert.equal(env.root.dataset.palette, 'green');
    env.transitions[1].finish(); await Promise.resolve();
    assert.equal(env.classes.size, 0); assert.equal(env.sheets.size, 0);
});

test('chat wallpaper defaults to doodles and restores plain independently of the theme', () => {
    const env = environment({ reduced: true });
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    const bootstrap = html.match(/<script>([\s\S]*?compose-theme[\s\S]*?)<\/script>/)[1];
    function reload() {
        const dataset = {};
        runInNewContext(bootstrap, {
            document: { documentElement: { dataset } },
            localStorage: { getItem: key => env.storage.get(key) },
        });
        return dataset;
    }
    assert.equal(reload().wallpaper, undefined);
    changeAppearance(env.control, 'theme', 'dark', () => {});
    changeAppearance(env.control, 'palette', 'green', () => {});
    changeAppearance(env.control, 'wallpaper', 'plain', () => {});
    assert.deepEqual(reload(), { theme: 'dark', palette: 'green', wallpaper: 'plain' });
    changeAppearance(env.control, 'wallpaper', 'doodles', () => {});
    assert.equal(env.root.dataset.wallpaper, 'doodles');
    assert.deepEqual(reload(), { theme: 'dark', palette: 'green' });
});
