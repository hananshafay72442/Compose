import { io } from 'socket.io-client';

export function roomSocket() {
  return io({ autoConnect: false, transports: ['websocket', 'polling'], tryAllTransports: true, auth: async callback => {
    try {
      const response = await fetch('/api/auth/csrf', { credentials: 'same-origin', cache: 'no-store' });
      const data = await response.json();
      callback({ csrfToken: data.csrf_token });
    } catch { callback({}); }
  } });
}
