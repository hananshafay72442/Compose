const handledThisSession = new Set();
const keyFor = userId => `compose:notification-prompt:v1:${userId}`;

export function notificationChoiceMade(userId) {
    const key = keyFor(userId);
    try { return handledThisSession.has(key) || Boolean(localStorage.getItem(key)); }
    catch { return handledThisSession.has(key); }
}

export function rememberNotificationChoice(userId, choice) {
    const key = keyFor(userId);
    handledThisSession.add(key);
    try { localStorage.setItem(key, choice); } catch { /* Keep the choice for this session if storage is unavailable. */ }
}
