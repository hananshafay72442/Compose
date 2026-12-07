import {connectionFetch} from '../../app/connection.js';

async function request(path, options = {}) {
    let response;

    try {
        response = await connectionFetch(`/api/auth${path}`, {
            ...options,
            credentials: 'same-origin',
        });
    } catch (error) {
        throw error;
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

        throw Object.assign(new Error(message), { status: response.status, code: data.code });
    }

    return data;
}

async function submit(path, fields) {
    // Retry only an explicit CSRF rejection: Flask rejects it before running the action.
    for (let attempt = 0; attempt < 2; attempt += 1) {
        const { csrf_token } = await request('/csrf', { cache: 'no-store' });
        try {
            return await request(path, {
                method: 'POST', cache: 'no-store',
                headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrf_token },
                body: JSON.stringify(fields),
            });
        } catch (error) {
            if (attempt === 0 && error.status === 400 && error.code === 'csrf_error') continue;
            throw error;
        }
    }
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

export function turnstileStatus(signal) {
    return request('/turnstile', { cache: 'no-store', signal });
}

export function requestVerification(email, next, turnstile_token) {
    return submit('/registration/verification', { email, next, turnstile_token });
}

export function registrationContext(verificationToken) {
    return submit('/registration/context', verificationToken ? { verification_token: verificationToken } : {});
}

export async function getUser(signal) {
    const response = await connectionFetch('/api/auth/me', {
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

export function requestPasswordReset(email, turnstile_token) {
    return submit('/password/forgot', { email, turnstile_token });
}
export function resetPassword(fields) {
    return submit('/password/reset', fields);
}
