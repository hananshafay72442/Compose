import { test } from 'node:test';
import assert from 'node:assert/strict';
const response = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

test('writes reuse a CSRF token and refresh after a session change', async () => {
  const original = globalThis.fetch;
  const calls = [];
  let nextToken = 0;
  let rejectToken = false;
  globalThis.fetch = async (path, options = {}) => {
    calls.push({ path, ...options });
    if (path === '/api/auth/csrf') return response({ csrf_token: `token-${++nextToken}` });
    if (rejectToken) { rejectToken = false; return response({ error: 'Expired', code: 'csrf_error' }, 400); }
    return response({ ok: true });
  };
  try {
    const { roomRequest } = await import('../src/features/rooms/workspaceApi.js?csrf-test');
    await roomRequest('/test', { method: 'POST', body: { body: 'Hello' } });
    await roomRequest('/test', { method: 'POST', body: { body: 'Again' } });
    assert.equal(nextToken, 1);
    assert.equal(calls.at(-1).body, JSON.stringify({ body: 'Again' }));
    rejectToken = true;
    await roomRequest('/test', { method: 'POST', body: { body: 'New session' } });
    assert.equal(nextToken, 2);
    assert.equal(calls.at(-1).headers['X-CSRFToken'], 'token-2');
  } finally { globalThis.fetch = original; }
});

test('ordinary validation errors are returned without resubmitting', async () => {
  const original = globalThis.fetch;
  let writes = 0;
  globalThis.fetch = async path => {
    if (path === '/api/auth/csrf') return response({ csrf_token: 'test-token' });
    writes += 1;
    return response({ error: 'Sharing is restricted' }, 403);
  };
  try {
    const { roomRequest } = await import('../src/features/rooms/workspaceApi.js?error-test');
    await assert.rejects(roomRequest('/test', { method: 'POST', body: {} }), error => error.status === 403);
    assert.equal(writes, 1);
  } finally { globalThis.fetch = original; }
});
