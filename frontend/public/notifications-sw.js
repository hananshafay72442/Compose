/* Push notifications and a public, self-contained offline fallback.
 * Never cache authenticated HTML, API responses, workspace data or OAuth redirects.
 * Bump this version when the fallback document changes.
 */
const offlineCachePrefix = 'compose-offline-';
const offlineCache = offlineCachePrefix + 'v1';
const offlinePath = '/offline.html';

self.addEventListener('install', event => event.waitUntil((async () => {
    const response = await fetch(offlinePath, { cache:'reload', credentials:'omit', redirect:'error' });
    if (!response.ok || !response.headers.get('Content-Type')?.includes('text/html')) throw new Error('Offline page unavailable');
    const html = await response.text();
    // Reject an accidental SPA fallback or login redirect rather than caching it.
    if (!html.includes('name="compose-offline" content="v1"')) throw new Error('Invalid offline page');
    const cache = await caches.open(offlineCache);
    await cache.put(offlinePath, new Response(html, { headers: {'Content-Type':'text/html; charset=utf-8'} }));
    await self.skipWaiting();
})()));

self.addEventListener('activate', event => event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(offlineCachePrefix) && key !== offlineCache).map(key => caches.delete(key)));
    await self.clients.claim();
})()));

function appNavigation(request) {
    if (request.method !== 'GET' || request.mode !== 'navigate') return false;
    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return false;
    // Do not turn API, authentication callbacks, static files or downloads into HTML.
    if (url.pathname === offlinePath) return true;
    if (/^\/(api|internal|socket\.io|collab|assets|static)(\/|$)/i.test(url.pathname)) return false;
    return !/\.[^/]+$/.test(url.pathname);
}

async function offlineResponse() {
    const cached = await caches.open(offlineCache).then(cache => cache.match(offlinePath)).catch(() => null);
    const html = cached ? await cached.text() : '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline · Compose</title><h1>Compose — You’re offline</h1><p>Reconnect to the internet and refresh this page.</p></html>';
    // A synthetic response retains the requested route, including any document link.
    return new Response(html, {status:503, headers:{
        'Content-Type':'text/html; charset=utf-8',
        'Cache-Control':'no-store',
        'X-Robots-Tag':'noindex',
        'Referrer-Policy':'no-referrer',
        'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; img-src data:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"
    }});
}

async function navigateOnlineFirst(request) {
    try {
        const response = await fetch(request);
        // Preserve successful pages, redirects and genuine 401/403/404 responses.
        if (![502,503,504].includes(response.status)) return response;
    } catch { /* The network is unreachable. */ }
    return offlineResponse();
}

self.addEventListener('fetch', event => {
    if (appNavigation(event.request)) event.respondWith(navigateOnlineFirst(event.request));
});

const inboxUrl = '/dashboard/notifications';
const chatUpdates = new Map();
const chatTag = /^compose-chat-(\d+)-(\d+)-(\d+)$/;
// Chrome for Android may generate a large icon when it is omitted. Use a
// transparent pixel in that slot so the installed app's icon stays visible once.
const transparentIcon = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGBgAAAABQABpfZFQAAAAABJRU5ErkJggg==';
const android = self.navigator?.userAgentData?.platform === 'Android'
    || /\bAndroid\b/i.test(self.navigator?.userAgent || '');

function dashboardUrl(value) {
    try {
        const url = new URL(value, self.location.origin);
        if (url.origin === self.location.origin && url.pathname.startsWith('/dashboard/')) {
            return url.pathname + url.search;
        }
    } catch { /* Use the fallback URL. */ }
    return '/dashboard/deadlines';
}

function summary(messages) {
    const chats = new Map();
    for (const message of messages) {
        const group = chats.get(message.chat);
        if (group) group.push(message);
        else chats.set(message.chat, [message]);
    }
    if (chats.size === 1) {
        const [latest] = messages;
        const sameSender = latest.sender && messages.every(message => message.sender === latest.sender);
        const title = sameSender ? `${latest.title} · ${latest.sender}` : latest.title;
        const body = messages.slice(0, 3).map(message => sameSender ? message.preview : message.body).join('\n');
        return { title, body, url: latest.url, actions: [{ action: 'view-chats', title: 'View chats' }] };
    }
    const total = messages.length === 100 ? '99+' : messages.length;
    const latestByChat = [...chats.values()].map(([latest]) => latest);
    const body = latestByChat.slice(0, 3).map(latest => `${latest.title} · ${latest.body}`);
    if (chats.size > 3) body.push(`+${chats.size - 3} more chats`);
    const actions = latestByChat.slice(0, 2).map(message => ({
        action: `chat:${message.id}`,
        title: message.title,
    }));
    return { title: `${total} messages in ${chats.size} chats`, body: body.join('\n'), url: inboxUrl, actions };
}

async function updateChat(data, options, conversation, legacyPrefix) {
    const active = await self.registration.getNotifications().catch(() => []);
    const previous = active.find(item => item.tag === options.tag)?.data?.messages || [];
    const id = data.chatMessageId;
    // Keep the latest 100 IDs so retries do not inflate the summary.
    if (previous.some(message => message.id === id) || (previous.length === 100 && id < previous.at(-1).id)) return;
    const messages = [...previous, {
        id, chat: conversation, title: data.title, body: data.body,
        sender: data.sender, preview: data.preview, url: options.data.url,
    }].sort((a, b) => b.id - a.id).slice(0, 100);
    const view = summary(messages);
    await self.registration.showNotification(view.title, {
        ...options, body: view.body,
        actions: view.actions,
        data: { url: view.url, messages },
    });
    // Retire cards from the former per-chat layout after the new summary appears.
    for (const item of active) if (item.tag.startsWith(legacyPrefix)) item.close();
}

function showPush(data, url) {
    const tag = String(data.tag || 'compose-room');
    const options = {
        body: data.body, tag, renotify: false, icon: android ? transparentIcon : '/compose-fold-192.png',
        badge: '/compose-fold-badge-96.png', data: { url }, timestamp: Date.now(),
    };
    const conversation = chatTag.exec(tag);
    if (!conversation || !Number.isSafeInteger(data.chatMessageId)
        || data.chatMessageId <= 0 || !self.registration.getNotifications) {
        return self.registration.showNotification(data.title, options);
    }
    const [, recipient, room, group] = conversation;
    const summaryTag = `compose-chats-${recipient}`;
    // Serialize all conversations for this recipient so simultaneous pushes cannot overwrite one another.
    const previous = chatUpdates.get(summaryTag) || Promise.resolve();
    const update = previous.catch(() => {}).then(() => updateChat(
        data, { ...options, tag: summaryTag }, `${room}-${group}`, `compose-chat-${recipient}-`,
    ));
    chatUpdates.set(summaryTag, update);
    return update.finally(() => {
        if (chatUpdates.get(summaryTag) === update) chatUpdates.delete(summaryTag);
    });
}

self.addEventListener('push', event => {
    let data;
    try { data = event.data?.json(); } catch { return; }
    if (!data || typeof data.title !== 'string' || typeof data.body !== 'string') return;
    event.waitUntil(Promise.all([
        showPush(data, dashboardUrl(data.url)),
        self.clients.matchAll({ type: 'window', includeUncontrolled: true })
            .then(clients => clients.forEach(client => client.postMessage({ type: 'compose-notification' }))),
    ]));
});

self.addEventListener('notificationclick', event => {
    event.notification.close();
    const data = event.notification.data;
    const chat = event.action?.startsWith('chat:')
        ? data?.messages?.find(message => `chat:${message.id}` === event.action)
        : null;
    const destination = event.action === 'view-chats' ? inboxUrl : dashboardUrl(chat?.url || data?.url);
    const url = new URL(destination, self.location.origin);
    event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async clients => {
        const existing = clients.find(client => client.url === url.href);
        if (existing) return existing.focus();
        const client = clients.find(client => new URL(client.url).origin === self.location.origin);
        if (client) {
            const updated = await client.navigate(url.href);
            if (updated) return updated.focus();
        }
        return self.clients.openWindow(url.href);
    }));
});
