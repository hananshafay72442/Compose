import test from 'node:test';
import assert from 'node:assert/strict';
import { loadAnalytics, preferenceKey, readPreferences, savePreferences } from '../src/features/privacy/preferences.js';

test('analytics stays blocked without an explicit valid choice; opt-in loads once', () => {
    const values = new Map();
    const scripts = [];
    globalThis.localStorage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
    globalThis.window = {};
    globalThis.location = { pathname: '/' };
    globalThis.document = { getElementById: id => scripts.find(s => s.id === id), createElement: () => ({}), head: { append: script => scripts.push(script) } };
    loadAnalytics(); assert.equal(scripts.length, 0);
    values.set(preferenceKey, '{broken'); loadAnalytics(); assert.equal(scripts.length, 0);
    values.set(preferenceKey, JSON.stringify({ version: 1, analytics: 'true' }));
    assert.equal(readPreferences(), null); loadAnalytics(); assert.equal(scripts.length, 0);
    savePreferences(false); loadAnalytics(); assert.equal(scripts.length, 0);
    savePreferences(true); loadAnalytics(); loadAnalytics();
    assert.equal(scripts.length, 1);
    location.pathname = '/reset-password';
    scripts.length = 0; loadAnalytics(); assert.equal(scripts.length, 0);
    location.pathname = '/'; loadAnalytics();
    assert.match(scripts[0].src, /^https:\/\/www.googletagmanager.com\//);
    assert.equal(window.dataLayer[0].event, 'gtm.js');
    globalThis.localStorage = { getItem: () => { throw Error('blocked'); } };
    assert.equal(readPreferences(), null);
    delete globalThis.localStorage; delete globalThis.document; delete globalThis.window; delete globalThis.location;
});
