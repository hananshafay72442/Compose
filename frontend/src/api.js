import {connectionFetch} from './app/connection.js';

// Cache only the CSRF token in memory. A rejected token is refreshed once;
// Flask rejects that request before any data can be changed.
let csrfToken;
let csrfExpires = 0;
let csrfRequest;
async function token() {
  if (csrfToken && Date.now() < csrfExpires) return csrfToken;
  if (!csrfRequest) {
    csrfRequest = connectionFetch('/api/auth/csrf', { credentials: 'same-origin', cache: 'no-store' })
      .then(async response => {
        if (!response.ok) throw new Error('Please sign in again.');
        const data = await response.json();
        if (typeof data.csrf_token !== 'string') throw new Error('Please sign in again.');
        csrfToken = data.csrf_token;
        csrfExpires = Date.now() + 5 * 60 * 1000;
        return csrfToken;
      }).finally(() => { csrfRequest = null; });
  }
  return csrfRequest;
}

export async function apiRequest(path, { method = 'GET', body, signal, cache = 'no-store' } = {}) {
  const headers = {};
  if (body && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(body);
  }
  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (method !== 'GET') headers['X-CSRFToken'] = await token();
    const response = await connectionFetch('/api' + path, {
      method, body, headers, signal, credentials: 'same-origin', cache,
    }).catch(cause => {
      if (signal?.aborted || cause.name === 'AbortError') throw cause;
      throw Object.assign(new Error('Could not reach the server. Please try again.', { cause }), { code: 'network_error' });
    });
    if (response.ok) return response;
    const result = await response.json().catch(() => ({}));
    if (method !== 'GET' && response.status === 400 && result.code === 'csrf_error' && attempt === 0) {
      csrfToken = null; csrfExpires = 0;
      continue;
    }
    const error = new Error(result.error || 'The request failed. Please try again.');
    error.status = response.status;
    throw error;
  }
}

export async function api(path, options) { return (await apiRequest(path, options)).json(); }
