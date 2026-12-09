import {connectionFetch} from '../../app/connection.js';

function buildUrl(baseUrl, path) {
    return baseUrl.replace(/\/+$/, '') + path;
}

async function request(path, { baseUrl = '/api', signal, ...options } = {}) {
    let response;
    try {
        response = await (baseUrl==='/api'?connectionFetch:fetch)(buildUrl(baseUrl, path), {
            ...options,
            credentials: 'same-origin',
            cache: 'no-store',
            signal,
        });
    } catch (error) {
        if (error.name === 'AbortError' || error.code === 'network_error' || signal?.aborted) throw error;
        throw new Error('Could not reach the server. Please try again.', { cause: error });
    }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        const error = new Error(data.error || 'Could not load rooms. Please try again.');
        error.status = response.status;
        throw error;
    }
    return data;
}

async function submit(path, fields, options) {
    const { csrf_token } = await request('/auth/csrf', options);
    return request(path, {
        ...options,
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrf_token },
        body: JSON.stringify(fields),
    });
}

export function createRoom({ roomName, description = '', preset = 'university', avatar, settings }, options) {
    return submit('/room', {
        roomName: roomName.trim(), description: description.trim(), preset, avatar, settings,
    }, options);
}

export async function listRooms(options) {
    const data = await request('/room', options);
    return data.rooms;
}

export function getRoom(token, options) {
    return request('/room/' + encodeURIComponent(token), options);
}

export function joinRoom(token, options) {
    return submit('/room/join', { token: token.trim() }, options);
}
