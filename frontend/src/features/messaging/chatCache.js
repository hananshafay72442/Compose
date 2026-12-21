// History stays in memory, scoped to the signed-in account. A chat can
// paint immediately while the active socket catches up on any changes.
const histories = new Map();
const maxChats = 20;
const pageSize = 50;
const maxPages = 3;
const draftPrefix = 'compose.chat-draft:';
const drafts = new Map();

export function chatKey(userId, roomId, groupId) {
  return `${userId}:${roomId}:${groupId}`;
}

export function rememberHistory(key, { messages, pins, hasMore, syncedAt }) {
  const limit = pageSize * maxPages;
  histories.delete(key);
  histories.set(key, {
    messages: messages.slice(-limit), pins, hasMore: hasMore || messages.length > limit, syncedAt,
  });
  if (histories.size > maxChats) histories.delete(histories.keys().next().value);
}

export function forgetHistory(key) {
  histories.delete(key);
}

export function recentHistory(key, latestId, now = Date.now()) {
  const entry = histories.get(key);
  if (!entry || now - entry.syncedAt > 300000) return null;
  const newer = latestId > (entry.messages.at(-1)?.id ?? 0);
  return { ...entry, pages: Math.max(1, Math.ceil(entry.messages.length / pageSize)),
    refreshIn: newer ? 0 : Math.max(0, entry.syncedAt + 15000 - now) };
}

// Only unsent text and selected mention IDs survive a reload in this tab.
// The in-memory copy also works when browser storage is unavailable.
export function readDraft(key) {
  if (drafts.has(key)) return drafts.get(key);
  try {
    const draft = JSON.parse(sessionStorage.getItem(draftPrefix + key));
    if (typeof draft?.body === 'string' && draft.body.length <= 2000 && Array.isArray(draft.mentionIds)) return draft;
  } catch { /* Ignore inaccessible or malformed browser data. */ }
  return { body: '', mentionIds: [] };
}

export function saveDraft(key, body, taggedMembers) {
  const draft = { body, mentionIds: taggedMembers.map(member => member.id) };
  if (body) drafts.set(key, draft);
  else drafts.delete(key);
  try {
    if (body) sessionStorage.setItem(draftPrefix + key, JSON.stringify(draft));
    else sessionStorage.removeItem(draftPrefix + key);
  } catch { /* Keep the draft in this tab's memory. */ }
}

export function clearChatCache() {
  histories.clear();
  drafts.clear();
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const key = sessionStorage.key(i);
      if (key?.startsWith(draftPrefix)) sessionStorage.removeItem(key);
    }
  } catch { /* Sign-out must still complete. */ }
}
