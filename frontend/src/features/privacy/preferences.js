export const preferenceKey = 'compose-privacy-v1';
export function readPreferences() {
    try {
        const value = JSON.parse(localStorage.getItem(preferenceKey));
        return value?.version === 1 && typeof value.analytics === 'boolean' ? value : null;
    } catch { return null; }
}
export function savePreferences(analytics) {
    const value = { version: 1, analytics: analytics === true, updatedAt: new Date().toISOString() };
    try { localStorage.setItem(preferenceKey, JSON.stringify(value)); } catch { /* Use this choice for this page only. */ }
    return value;
}
export function loadAnalytics(preferences = readPreferences()) {
    if (['/reset-password', '/forgot-password', '/verify-email', '/complete-account'].includes(location.pathname)) return;
    if (!preferences?.analytics || document.getElementById('compose-analytics')) return;
    window.dataLayer = window.dataLayer || [];
    // The container must contain analytics only. Advertising needs a separate choice.
    window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
    const script = document.createElement('script');
    script.id = 'compose-analytics'; script.async = true;
    script.src = 'https://www.googletagmanager.com/gtm.js?id=GTM-MWB7X4T2';
    document.head.append(script);
}
export function clearAnalyticsCookies() {
    const host = location.hostname.split('.');
    const domains = ['', ...host.map((_, i) => '.' + host.slice(i).join('.'))];
    for (const cookie of document.cookie.split(';')) {
        const name = cookie.split('=')[0].trim();
        if (!/^(_ga($|_)|_gid$|_gat($|_))/.test(name)) continue;
        for (const domain of domains) document.cookie = `${name}=; Max-Age=0; path=/;${domain ? ` domain=${domain};` : ''} SameSite=Lax`;
    }
}
