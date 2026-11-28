/* This worker handles notifications only; authenticated pages are never cached. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
const chatUpdates = new Map();

async function updateChat(data, options) {
    const { tag } = options;
    const active = await self.registration.getNotifications({ tag }).catch(() => []);
    const previous = active[0]?.data?.chat;
    const ids = previous?.ids || [];
    const id = data.chatMessageId;
    // Once the count reads 99+, older IDs cannot affect the count or previews.
    if (ids.includes(id) || (ids.length === 100 && id < ids[99])) return;
    const newestFirst = (a, b) => b.id - a.id;
    const latest = [...(previous?.latest || []), { id, body: data.body, url: options.data.url, title: data.title }]
        .sort(newestFirst).slice(0, 2);
    const messageIds = [...ids, id].sort((a, b) => b - a).slice(0, 100);
    const count = messageIds.length;
    const title = count === 1 ? latest[0].title : `${latest[0].title} (${count === 100 ? '99+' : count})`;
    await self.registration.showNotification(title, {
        ...options,
        body: latest.map(message => message.body).join('\n'),
        data: { url: latest[0].url, chat: { ids: messageIds, latest } },
    });
}

function showPush(data, url) {
    const tag = String(data.tag || 'compose-room');
    const options = {
        body: data.body, tag, renotify: false, icon: '/compose-icon-192.png',
        badge: '/compose-badge-96.png', data: { url }, timestamp: Date.now(),
    };
    if (!Number.isSafeInteger(data.chatMessageId) || data.chatMessageId <= 0 || !self.registration.getNotifications) {
        return self.registration.showNotification(data.title, options);
    }
    // Finish replacing this chat's card before the next push reads it.
    const previous = chatUpdates.get(tag) || Promise.resolve();
    const update = previous.catch(() => {}).then(() => updateChat(data, options));
    chatUpdates.set(tag, update);
    return update.finally(() => {
        if (chatUpdates.get(tag) === update) chatUpdates.delete(tag);
    });
}

self.addEventListener('push', event => {
    let data;
    try { data = event.data?.json(); } catch { return; }
    if (!data || typeof data.title !== 'string' || typeof data.body !== 'string') return;
    let url = '/dashboard/deadlines';
    try { const parsed = new URL(data.url, self.location.origin); if (parsed.origin === self.location.origin && parsed.pathname.startsWith('/dashboard/')) url = parsed.pathname + parsed.search; } catch { /* Use the fallback URL. */ }
    event.waitUntil(Promise.all([
        showPush(data, url),
        self.clients.matchAll({type:'window', includeUncontrolled:true}).then(clients => clients.forEach(client => client.postMessage({type:'compose-notification'}))),
    ]));
});
self.addEventListener('notificationclick', event => {
    event.notification.close();
    const url = new URL(event.notification.data?.url || '/dashboard/deadlines', self.location.origin);
    if (url.origin !== self.location.origin) return;
    event.waitUntil(self.clients.matchAll({type:'window', includeUncontrolled:true}).then(async clients => {
        const client = clients.find(item => new URL(item.url).origin === self.location.origin);
        if (client) { await client.navigate(url.href); return client.focus(); }
        return self.clients.openWindow(url.href);
    }));
});
