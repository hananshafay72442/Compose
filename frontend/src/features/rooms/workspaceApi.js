export async function roomRequest(path, { method = 'GET', body, signal } = {}) {
  const headers = {};
  if (method !== 'GET') {
    const response = await fetch('/api/auth/csrf', { credentials: 'same-origin', cache: 'no-store', signal });
    if (!response.ok) throw new Error('Please sign in again.');
    headers['X-CSRFToken'] = (await response.json()).csrf_token;
  }
  if (body && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(body);
  }
  const response = await fetch('/api' + path, {
    method, body, headers, signal, credentials: 'same-origin', cache: 'no-store',
  });
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    const error = new Error(result.error || 'The request failed. Please try again.');
    error.status = response.status;
    throw error;
  }
  return response;
}

