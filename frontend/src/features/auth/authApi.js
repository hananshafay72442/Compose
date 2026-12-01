async function request(path, options = {}) {
    let response;

    try {
        response = await fetch(`/api/auth${path}`, {
            ...options,
            credentials: 'same-origin',
        });
    } catch {
        throw new Error('Could not reach the server. Please try again.');
    }

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        const errors = data.errors || data.error;
        let message = 'Something went wrong. Please try again.';

        if (typeof errors === 'string') {
            message = errors;
        } else if (errors && typeof errors === 'object') {
            message = Object.entries(errors)
                .map(([field, messages]) => `${field.replaceAll('_', ' ')}: ${[].concat(messages).join(' ')}`)
                .join(' ');
        }

        throw new Error(message);
    }

    return data;
}

async function submit(path, fields) {
    // Fetch a fresh token because logging in clears the previous session.
    const { csrf_token } = await request('/csrf', { cache: 'no-store' });

    return request(path, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'X-CSRFToken': csrf_token,
        },
        body: JSON.stringify(fields),
    });
}

export function login(fields) {
    return submit('/login', fields);
}

export function register(fields) {
    return submit('/registration', fields);
}

export function verificationStatus(signal) {
    return request('/registration/verification', { cache: 'no-store', signal });
}

export function requestVerification(email, next) {
    return submit('/registration/verification', { email, next });
}

export async function getUser(signal) {
    const response = await fetch('/api/auth/me', {
        credentials: 'same-origin',
        cache: 'no-store',
        signal,
    }).catch(cause => {
        if (signal?.aborted) throw cause;
        throw Object.assign(new Error('Could not reach the server.', { cause }), { code: 'network_error' });
    });

    if (response.status === 401) {
        return null;
    }

    if (!response.ok) {
        throw Object.assign(new Error('Could not load your account.'), { status: response.status });
    }

    const data = await response.json();

    return data.user;
}

export function requestPasswordReset(email) {
    return submit('/password/forgot', { email });
}
export function resetPassword(fields) {
    return submit('/password/reset', fields);
}
