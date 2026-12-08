import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { createVideoApi } from './utils/api';
import { roomSocket } from '../rooms/roomSocket';
const VideoContext = createContext(null);
export function VideoProvider({ room, children }) {
  const api = useMemo(() => createVideoApi(room.token), [room.token]);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const socket = roomSocket();
    socket.on('connect', () => socket.emit('room:join', { token: room.token }, () => setRevision(value => value + 1)));
    socket.on('room:changed', event => { if (event.area === 'video') setRevision(value => value + 1); });
    socket.connect();
    return () => { socket.removeAllListeners(); socket.disconnect(); };
  }, [room.token]);
  const admin = ['owner', 'admin'].includes(room.role);
  const canDiscuss = !room.archived && (room.effectivePermissions?.restricted_messages ?? (room.canMessage && room.settings.messagingMode !== 'disabled' && (admin || room.settings.messagingMode !== 'admins')));
  const value = useMemo(() => ({ api, token: room.token, userId: room.userId, admin, canDiscuss, revision }), [api, room.token, room.userId, admin, canDiscuss, revision]);
  return <VideoContext.Provider value={value}>{children}</VideoContext.Provider>;
}
// Context hooks share their provider module.
// eslint-disable-next-line react-refresh/only-export-components
export function useVideo() { return useContext(VideoContext); }
