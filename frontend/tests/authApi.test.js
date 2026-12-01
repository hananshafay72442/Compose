import test from 'node:test';
import assert from 'node:assert/strict';
const response = (data, status = 200) => ({ ok: status < 400, status, json: async () => data });

test('auth forms refresh once after a CSRF rejection and reuse the submitted fields', async () => {
    const old = globalThis.fetch;
    let tokens = 0, writes = 0;
    const bodies = [];
    globalThis.fetch = async (path, options) => {
        if (path === '/api/auth/csrf') return response({ csrf_token: `token-${++tokens}` });
        assert.equal(path, '/api/auth/password/forgot');
        assert.equal(options.headers['X-CSRFToken'], `token-${tokens}`);
        bodies.push(options.body); writes++;
        return writes === 1 ? response({ error: 'Expired', code: 'csrf_error' }, 400) : response({ message: 'Queued' }, 202);
    };
    try {
        const { requestPasswordReset } = await import('../src/features/auth/authApi.js?csrf-retry');
        assert.equal((await requestPasswordReset('member@example.com')).message, 'Queued');
        assert.equal(tokens, 2); assert.equal(writes, 2); assert.equal(bodies[0], bodies[1]);
    } finally { globalThis.fetch = old; }
});

test('auth forms do not retry validation errors or loop on repeated CSRF errors', async () => {
    const old = globalThis.fetch;
    const { requestPasswordReset } = await import('../src/features/auth/authApi.js?bounded-retry');
    try {
        for (const csrf of [false, true]) {
            let writes = 0;
            globalThis.fetch = async path => {
                if (path.endsWith('/csrf')) return response({ csrf_token: 'token' });
                writes++;
                return response({ error: 'Rejected', code: csrf ? 'csrf_error' : 'validation_error' }, 400);
            };
            await assert.rejects(requestPasswordReset('member@example.com'), /Rejected/);
            assert.equal(writes, csrf ? 2 : 1);
        }
    } finally { globalThis.fetch = old; }
});
