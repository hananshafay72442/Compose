import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startupMarkup } from '../src/app/startupMarkup.js';
import { finishStartup } from '../src/app/finishStartup.js';

test('first-paint splash reuses the three original Compose faces and prism effect', () => {
    const original = readFileSync(new URL('../src/brand/logo/motion/violet/fold.svg', import.meta.url), 'utf8');
    const html = startupMarkup(original);
    const originalFaces = original.match(/<g class="cp-faces">([\s\S]*?)<\/g>/)[1];
    assert.ok(html.includes(originalFaces));
    assert.ok(html.includes('id="cp-startup-prism"'));
    assert.ok(html.includes('class="cp-beam-prism"') || html.includes('cp-sweep-beam cp-beam-prism'));
    assert.ok(html.includes('800ms'));
    assert.ok(html.includes('prefers-reduced-motion:no-preference'));
    assert.ok(html.includes('Loading Compose'));
    assert.ok(html.includes('Try again'));
    assert.throws(() => startupMarkup('<svg/>'), /missing original logo faces/);
});

function fixture({ active = true, reduced = false } = {}) {
    const htmlAttrs = new Set(active ? ['data-compose-starting'] : []);
    const attrs = new Map();
    const callbacks = [];
    let removed = false;
    const splash = {
        hasAttribute: key => attrs.has(key),
        setAttribute: (key, value) => attrs.set(key, value),
        remove: () => { removed = true; },
        addEventListener: () => {},
    };
    const doc = {
        getElementById: () => removed ? null : splash,
        documentElement: {
            hasAttribute: key => htmlAttrs.has(key),
            removeAttribute: key => htmlAttrs.delete(key),
        },
        defaultView: {
            matchMedia: () => ({matches: reduced}),
            setTimeout: (callback, delay) => callbacks.push({callback, delay}),
        },
    };
    return { doc, splash, attrs, htmlAttrs, callbacks, removed: () => removed };
}

test('route commit immediately releases interaction, without waiting for animation completion', () => {
    const f = fixture();
    finishStartup(f.doc);
    assert.equal(f.attrs.get('aria-hidden'), 'true');
    assert.equal(f.splash.inert, true);
    assert.equal(f.attrs.has('data-ready'), true);
    finishStartup(f.doc);
    assert.equal(f.callbacks.length, 1);
    assert.equal(f.callbacks[0].delay, 160);
    f.callbacks[0].callback();
    assert.equal(f.removed(), true);
    assert.equal(f.htmlAttrs.has('data-compose-starting'), false);
});

test('reduced motion and non-workspace routes remove splash immediately', () => {
    for (const options of [{reduced:true}, {active:false}]) {
        const f = fixture(options);
        finishStartup(f.doc);
        assert.equal(f.removed(), true);
        assert.equal(f.callbacks.length, 0);
    }
});
