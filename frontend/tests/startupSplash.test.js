import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startupMarkup, FACE_DURATION, FACE_STEP, LOCK_START, LOCK_DURATION, LOCK_END, LETTER_START, LETTER_DURATION, FOLD_DURATION } from '../src/app/startupMarkup.js';
import { finishStartup, waitForStartup, initialContentPending, STARTUP_TIMEOUT } from '../src/app/finishStartup.js';

test('first-paint splash uses original faces and delays all letters until the mark locks', () => {
    const original = readFileSync(new URL('../src/brand/logo/motion/violet/fold.svg', import.meta.url), 'utf8');
    const html = startupMarkup(original);
    const originalFaces = original.match(/<g class="cp-faces">([\s\S]*?)<\/g>/)[1];
    for (const path of originalFaces.match(/<path\b[^>]*\/>/g)) assert.ok(html.includes(path));
    assert.equal((html.match(/class="cp-startup-layer cp-startup-face /g)||[]).length,3);
    assert.equal((html.match(/class="cp-startup-layer cp-startup-letter"/g)||[]).length,6);
    assert.ok(LETTER_START>LOCK_END);
    assert.ok(html.includes('--letter-delay:'+LETTER_START+'ms'));
    assert.ok(LOCK_START > FACE_DURATION + 2 * FACE_STEP);
    assert.ok(html.includes('cp-startup-lock '+LOCK_DURATION+'ms '+LOCK_START+'ms'));
    assert.ok(html.includes('cp-startup-letter '+LETTER_DURATION+'ms'));
    assert.equal(FOLD_DURATION,1800);
    assert.ok(html.includes('from{opacity:0;transform:translateY('+ (8*1.26/180*100) +'%)')); 
    assert.ok(html.includes('translateX('+ (214/530*100) +'%)'));
    assert.ok(html.includes('will-change:transform,opacity'));
    assert.ok(html.includes('data-motion-done'));
    assert.ok(html.includes('~ #root{opacity:0}'));
    assert.ok(FOLD_DURATION>LETTER_START);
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

test('initial content readiness waits for loading placeholders and non-lazy images',()=>{
    assert.equal(initialContentPending(null),true);
    assert.equal(initialContentPending({querySelector:()=>true}),true);
    assert.equal(initialContentPending({querySelector:()=>null,querySelectorAll:()=>[{complete:false}]}),true);
    assert.equal(initialContentPending({querySelector:()=>null,querySelectorAll:()=>[{complete:true}]}),false);
});
test('startup holds full wordmark while content is pending and releases after readiness',()=>{
    const f=fixture();let now=0,busy=true;
    f.splash.dataset={startedAt:'0'};
    const get=f.doc.getElementById;
    f.doc.getElementById=id=>id==='root'?{querySelector:()=>busy,querySelectorAll:()=>[]}:get();
    f.doc.querySelector=()=>null;f.doc.defaultView.performance={now:()=>now};f.doc.defaultView.clearTimeout=()=>{};
    const tick=t=>{now=t;f.callbacks.shift().callback();};
    waitForStartup(f.doc);tick(0);tick(FOLD_DURATION+100);assert.equal(f.attrs.has('data-ready'),false);
    busy=false;tick(FOLD_DURATION+200);assert.equal(f.attrs.has('data-ready'),false);
    tick(FOLD_DURATION+300);assert.equal(f.attrs.has('data-ready'),true);
});
test('stalled initial content releases to existing recovery UI at safety timeout',()=>{
    const f=fixture();f.splash.dataset={startedAt:'0'};
    f.doc.querySelector=()=>null;f.doc.defaultView.performance={now:()=>STARTUP_TIMEOUT};f.doc.defaultView.clearTimeout=()=>{};
    waitForStartup(f.doc);f.callbacks.shift().callback();assert.equal(f.attrs.has('data-ready'),true);
});

test('initial splash avoids querying expensive content during animation',()=>{
    const f=fixture(); let now=0, scans=0;
    f.splash.dataset={startedAt:'0'};
    const get=f.doc.getElementById;
    f.doc.getElementById=id=>id==='root'?{querySelector:()=>{scans++;return false;},querySelectorAll:()=>[]}:get();
    f.doc.querySelector=()=>null; f.doc.defaultView.performance={now:()=>now}; f.doc.defaultView.clearTimeout=()=>{};
    waitForStartup(f.doc);
    f.callbacks.shift().callback(); now=250; f.callbacks.shift().callback();
    assert.equal(scans,0);
    now=FOLD_DURATION; f.callbacks.shift().callback();
    assert.equal(scans,1);
});
