import { io } from 'socket.io-client';

let csrfRequest;

function socketToken() {
  csrfRequest ??= fetch('/api/auth/csrf', { credentials: 'same-origin', cache: 'no-store' })
    .then(response => response.json())
    .then(data => data.csrf_token)
    .finally(() => { csrfRequest = undefined; });
  return csrfRequest;
}

export function roomSocket(namespace) {
  let initialAuth;
  let generation = 0;
  const socket = io(namespace, {
    autoConnect: false,
    forceNew: Boolean(namespace),
    transports: ['websocket', 'polling'],
    tryAllTransports: true,
    auth: async callback => {
      if (initialAuth) {
        const auth = initialAuth;
        initialAuth = undefined;
        callback(auth);
        return;
      }
      try { callback({ csrfToken: await socketToken() }); }
      catch { callback({}); }
    },
  });
  const connect = socket.connect.bind(socket);
  const disconnect = socket.disconnect.bind(socket);

  socket.connect = () => {
    if (socket.active) return socket;
    const attempt = ++generation;
    // The server reads cookies from the transport handshake, before namespace auth.
    socketToken().then(csrfToken => ({ csrfToken }), () => ({})).then(auth => {
      if (attempt !== generation) return;
      initialAuth = auth;
      connect();
    });
    return socket;
  };
  socket.disconnect = () => {
    generation += 1;
    return disconnect();
  };
  return socket;
}
