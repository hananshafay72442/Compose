import { api } from '../../api';
export function pushSupported() {
    return window.isSecureContext && 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window;
}
export async function enableBrowserPush(config) {
    if (!pushSupported()) throw new Error('Browser alerts need a supported browser and HTTPS (or localhost).');
    if (!config?.configured) throw new Error('Browser alerts are not available yet. Your Compose inbox still works.');
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') throw new Error('Notifications were not allowed. You can change this in your browser’s site settings.');
    await navigator.serviceWorker.register('/notifications-sw.js');
    const registration = await navigator.serviceWorker.ready;
    const text = config.publicKey.replace(/-/g, '+').replace(/_/g, '/');
    const key = Uint8Array.from(atob(text + '='.repeat((4 - text.length % 4) % 4)), char => char.charCodeAt(0));
    const subscription = await registration.pushManager.getSubscription() || await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    await api('/notifications/subscriptions', { method: 'POST', body: subscription.toJSON() });
}
export async function disableBrowserPush() {
    const registration = await navigator.serviceWorker?.getRegistration();
    const subscription = await registration?.pushManager?.getSubscription();
    if (subscription) {
        await api('/notifications/subscriptions', { method: 'DELETE', body: { endpoint: subscription.endpoint } });
        await subscription.unsubscribe();
    }
}
export async function signOut(destination = '/login') {
    let subscription;
    try {
        const registration = await navigator.serviceWorker?.getRegistration();
        subscription = await registration?.pushManager?.getSubscription();
    } catch { /* Browser storage failures must not prevent signing out. */ }
    await api('/auth/logout', { method: 'POST', body: { endpoint: subscription?.endpoint } });
    try { await subscription?.unsubscribe(); } catch { /* The server already removed this browser's subscription. */ }
    window.location.assign(destination);
}
