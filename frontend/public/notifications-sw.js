/* This worker handles notifications only; authenticated pages are never cached. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('push', event => {
    let data;
    try { data = event.data?.json(); } catch { return; }
    if (!data || typeof data.title !== 'string' || typeof data.body !== 'string') return;
    let url = '/dashboard/deadlines';
    try { const parsed = new URL(data.url, self.location.origin); if (parsed.origin === self.location.origin && parsed.pathname.startsWith('/dashboard/')) url = parsed.pathname + parsed.search; } catch { /* Use the events page. */ }
    event.waitUntil(Promise.all([
        // Use the original Compose artwork, with its monochrome panel shape
        // for Android's small status-bar icon. Stable tags deduplicate retries.
        self.registration.showNotification(data.title, { body: data.body, tag: String(data.tag || 'compose-room'), renotify: false, icon: '/compose-icon-192.png', badge: '/compose-badge-96.png', data: { url }, timestamp: Date.now() }),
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
