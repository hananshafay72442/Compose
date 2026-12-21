import test from 'node:test';
import assert from 'node:assert/strict';
import { chatKey, clearChatCache, forgetHistory, readDraft, recentHistory, rememberHistory, saveDraft } from '../src/features/messaging/chatCache.js';

const first = chatKey(1, 1, 1);
const others = [chatKey(2, 1, 1), chatKey(1, 2, 1), chatKey(1, 1, 2)];

test('a quick return reuses only this account and group, and a changed preview or stale history refreshes immediately', () => {
    clearChatCache();
    rememberHistory(first, { messages: [{ id: 12 }], pins: [{id:12}], hasMore: false, syncedAt: 1000 });
    assert.equal(recentHistory(first, 12, 2000).refreshIn, 14000);
    assert.equal(recentHistory(first, 13, 2000).refreshIn, 0);
    assert.equal(recentHistory(first, 12, 17000).refreshIn, 0);
    assert.equal(recentHistory(first, 12, 302000), null);
    for (const key of others) assert.equal(recentHistory(key, 12, 2000), null);
    forgetHistory(first);
    assert.equal(recentHistory(first, 12, 2000), null);
});

test('large timelines are bounded and earlier messages remain pageable', () => {
    clearChatCache();
    const messages = Array.from({ length: 185 }, (_, i) => ({ id: i + 1 }));
    rememberHistory(first, { messages, pins: [], hasMore: false, syncedAt: 1000 });
    const cached = recentHistory(first, 185, 1100);
    assert.equal(cached.pages, 3);
    assert.equal(cached.messages[0].id, 36);
    assert.equal(cached.hasMore, true);
    for (let i = 2; i <= 21; i++) rememberHistory(chatKey(1, 1, i), { messages: [], pins: [], syncedAt: 1000 });
    assert.equal(recentHistory(first, 185, 1200), null);
});

test('drafts survive reload, keep selected mentions and clear on send or sign out', async t => {
    const storage = new Map([['other', 'untouched']]);
    globalThis.sessionStorage = {
        getItem: key => storage.get(key) ?? null, setItem: (key,value) => storage.set(key,value),
        removeItem: key => storage.delete(key), key: i => [...storage.keys()][i],
        get length() { return storage.size; },
    };
    t.after(() => { delete globalThis.sessionStorage; clearChatCache(); });
    saveDraft(first, ' Hi @Aisha\n', [{id: 2, name:'Aisha', email:'private'}]);
    const reloaded = await import('../src/features/messaging/chatCache.js?reload');
    assert.deepEqual(reloaded.readDraft(first), {body: ' Hi @Aisha\n', mentionIds:[2]});
    for (const key of others) assert.equal(readDraft(key).body, '');
    assert.ok(!JSON.stringify([...storage]).includes('private'));
    saveDraft(first, '', []);
    assert.equal(reloaded.readDraft(first).body, '');
    for (const key of others) saveDraft(key, 'pending', []);
    clearChatCache();
    assert.deepEqual([...storage], [['other', 'untouched']]);
});

test('a draft still survives switching chats when storage is blocked', () => {
    saveDraft(first, 'first', []);
    saveDraft(others[0], 'second', []);
    assert.equal(readDraft(first).body, 'first');
    assert.equal(readDraft(others[0]).body, 'second');
    clearChatCache();
    assert.equal(readDraft(first).body, '');
});
