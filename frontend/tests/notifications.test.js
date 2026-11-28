import { test } from 'node:test';
import process from 'node:process';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { localDateTime, formatEventTime } from '../src/features/events/eventTime.js';

const source = await readFile(new URL('../public/notifications-sw.js', import.meta.url), 'utf8');
function worker(clients = [], active = new Map()) {
    const handlers = {}, shown = [], opened = [], messages = [];
    const self = {
        location: { origin: 'https://compose.example' },
        addEventListener: (name, handler) => { handlers[name] = handler; },
        registration: {
            getNotifications: async ({ tag }) => active.has(tag) ? [active.get(tag)] : [],
            showNotification: async (title, options) => {
                const notification = { title, ...options };
                shown.push(notification);
                active.set(options.tag, notification);
            },
        },
        clients: { matchAll: async () => clients, openWindow: async url => opened.push(url) },
    };
    clients.forEach(client => { client.postMessage = data => messages.push(data); });
    runInNewContext(source, { self, URL, Date });
    return { handlers, shown, opened, messages, active };
}
async function push(state, data) {
    let done = Promise.resolve();
    state.handlers.push({ data: { json: () => data }, waitUntil: promise => { done = promise; } });
    await done;
}

test('event local inputs round-trip to UTC without shifting the intended time', () => {
    const previous = process.env.TZ;
    process.env.TZ = 'Asia/Karachi';
    try {
        const input = localDateTime('2027-03-01T04:30:00Z');
        assert.equal(input, '2027-03-01T09:30');
        assert.equal(new Date(input).toISOString(), '2027-03-01T04:30:00.000Z');
        assert.equal(formatEventTime('2027-03-01T04:30:00Z', 'America/New_York'),
            new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/New_York' }).format(new Date('2027-03-01T04:30:00Z')));
    } finally { if (previous === undefined) delete process.env.TZ; else process.env.TZ = previous; }
});

test('push uses stable tags, refreshes open tabs, and rejects external destinations', async () => {
    const state = worker([{}]);
    await push(state, { title: 'Planning', body: 'Starts soon', tag: 'event-1', url: 'https://other.example/login' });
    assert.equal(state.shown[0].tag, 'event-1');
    assert.equal(state.shown[0].data.url, '/dashboard/deadlines');
    assert.equal(state.messages[0].type, 'compose-notification');
    await push(state, { title: 'Planning', body: 'Starts soon', tag: 'event-1', url: '/dashboard/events?event=12' });
    assert.equal(state.shown[1].data.url, '/dashboard/events?event=12');
    await push(state, { title: 13, body: 'Invalid' });
    assert.equal(state.shown.length, 2);
});

test('push shows a deadline notification with no Compose window open', async () => {
    const state = worker();
    const url = '/dashboard/rooms/123456?view=deadlines&deadline=12';
    await push(state, { title: 'Compose · Deadline reminder', body: 'Open Compose to view this notification.', tag: 'compose-room-12', url });
    assert.equal(state.shown.length, 1);
    assert.equal(state.shown[0].data.url, url);
    assert.equal(state.messages.length, 0);
});

test('clicking a reminder focuses the existing tab or opens Compose', async () => {
    let destination, focused = false, closed = false, done;
    const client = { url: 'https://compose.example/dashboard', navigate: async url => { destination = url; }, focus: async () => { focused = true; } };
    const state = worker([client]);
    const event = { notification: { data: { url: '/dashboard/events?event=12' }, close: () => { closed = true; } }, waitUntil: promise => { done = promise; } };
    state.handlers.notificationclick(event); await done;
    assert.equal(destination, 'https://compose.example/dashboard/events?event=12');
    assert.equal(focused, true); assert.equal(closed, true);
    const absent = worker();
    absent.handlers.notificationclick(event); await done;
    assert.equal(absent.opened[0], 'https://compose.example/dashboard/events?event=12');
});

function chatPush(tag, id, title = 'Programming') {
    return { title, tag, chatMessageId: id, body: `Mohid: Message ${id}`,
        url: `/dashboard/rooms/123456?view=chat&group=${tag.split('-').at(-1)}&message=${id}` };
}

test('chat pushes stack per conversation during bursts and worker restarts', async () => {
    const a = 'compose-chat-2-1-3', b = 'compose-chat-2-2-4';
    const state = worker();
    await Promise.all([push(state, chatPush(a, 10)), push(state, chatPush(b, 11)), push(state, chatPush(a, 13))]);
    const restarted = worker([], state.active);
    await push(restarted, chatPush(a, 12)); // Delivered late.
    await push(restarted, chatPush(a, 10)); // Delivered twice.
    const card = state.active.get(a);
    assert.equal(state.active.size, 2);
    assert.equal(card.title, 'Programming (3)');
    assert.equal(card.body, 'Mohid: Message 13\nMohid: Message 12');
    assert.equal(card.data.url, chatPush(a, 13).url);
    assert.equal(state.active.get(b).title, 'Programming');
    assert.equal(restarted.shown.length, 1);
    state.active.delete(a); // A tap or swipe clears the OS notification.
    await push(restarted, chatPush(a, 15));
    assert.equal(state.active.get(a).title, 'Programming');
    assert.equal(state.active.get(a).body, 'Mohid: Message 15');
});

test('a busy conversation caps the displayed count and keeps two previews', async () => {
    const state = worker(), tag = 'compose-chat-7-1-3';
    for (let id = 1; id <= 105; id++) await push(state, chatPush(tag, id));
    await push(state, chatPush(tag, 1));
    const card = state.active.get(tag);
    assert.equal(card.title, 'Programming (99+)');
    assert.equal(card.data.chat.ids.length, 100);
    assert.equal(card.body, 'Mohid: Message 105\nMohid: Message 104');
});
