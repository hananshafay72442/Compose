import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
const BoardContext = createContext(null);
const MIN_ZOOM = 0.1;
const MAX_ZOOM = 4;
const queuedActions = new Map();
const boardHistories = new Map();

function readCamera(board) {
  try {
    const saved = JSON.parse(localStorage.getItem(`whiteboard-camera:${board.publicId}`));
    if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)
      && saved.zoom >= MIN_ZOOM && saved.zoom <= MAX_ZOOM) return saved;
  } catch {
    // The camera is optional when browser storage is unavailable.
  }
  return board.viewport ?? { x: 0, y: 0, zoom: 1 };
}

function withoutPreview(previews, peer, key) {
  if (!peer || previews[peer]?.key !== key) return previews;
  const remaining = { ...previews };
  delete remaining[peer];
  return remaining;
}

export function BoardProvider({ children, room, boardId, onRemoved }) {
  const queueKey = `${room.userId}:${room.token}:${boardId}`;
  const surfaceSize = useRef({width:innerWidth,height:innerHeight});
  const [board, setBoard] = useState(null);
  const [elements, setElements] = useState([]);
  const [previews, setPreviews] = useState({});
  const [pending, setPending] = useState([]);
  const [busy, setBusy] = useState(false);
  const [connection, setConnection] = useState('joining');
  const [people, setPeople] = useState([]);
  const [problem, setProblem] = useState(null);
  const [fatalError, setFatalError] = useState(null);
  const [camera, setCamera] = useState({ x: 0, y: 0, zoom: 1 });
  const [history, setHistory] = useState(() => boardHistories.get(queueKey) || { undo: [], redo: [] });
  useEffect(() => { boardHistories.set(queueKey, history); }, [queueKey, history]);
  const socketRef = useRef(null);
  const controls = useRef(null);

  useEffect(() => {
    const socket = io({ autoConnect: false, auth: async callback => {
      try {
        const response = await fetch('/api/auth/csrf', { credentials: 'same-origin' });
        const data = await response.json();
        if (!disposed) callback({ csrfToken: data.csrf_token });
      } catch { if (!disposed) callback({}); }
    } });
    socketRef.current = socket;
    const queue = queuedActions.get(queueKey) || [];
    queuedActions.set(queueKey, queue);
    let joined = false;
    let opened = false;
    let disposed = false;
    let generation = 0;
    let sending = false;
    let retryTimer;

    function updatePending() {
      setBusy(queue.length > 0);
      setPending(queue.filter((job) => job.event === 'board:commit').map((job) => ({
        key: job.payload.key,
        element: job.payload.element,
      })));
    }

    function resetRetry() {
      clearTimeout(retryTimer);
      retryTimer = undefined;
    }

    function sendNext() {
      if (!joined || sending || retryTimer || !queue.length) return;
      const job = queue[0];
      const attempt = generation;
      sending = true;
      socket.timeout(6000).emit(job.event, job.payload, (error, result) => {
        if (disposed || attempt !== generation) return;
        sending = false;
        if (error || result?.retryable) {
          setProblem('Edits waiting to sync');
          if (joined) {
            retryTimer = setTimeout(() => {
              retryTimer = undefined;
              sendNext();
            }, 1800);
          }
          return;
        }

        queue.shift();
        updatePending();
        if (result?.ok) {
          if (result.element) setElements(items => [...items.filter(item => item.id !== result.element.id), result.element].sort((a,b) => a.id-b.id));
          setProblem(null);
          if (job.event === 'board:commit') {
            setHistory((current) => ({ undo: [...current.undo, job.payload.key], redo: [] }));
          } else {
            setHistory((current) => {
              const { key, active } = job.payload;
              return active
                ? { undo: [...current.undo, key], redo: current.redo.slice(0, -1) }
                : { undo: current.undo.slice(0, -1), redo: [...current.redo, key] };
            });
          }
        } else {
          if (job.event === 'board:commit' && socket.connected) {
            socket.emit('board:preview', { key: job.payload.key, element: null });
          }
          setProblem(result?.error ?? 'Edit could not be saved');
        }
        sendNext();
      });
    }

    controls.current = {
      enqueue(event, payload) {
        queue.push({ event, payload });
        updatePending();
        sendNext();
      },
      history(key, active) {
        if (!joined || queue.length) return;
        controls.current.enqueue('board:history', { key, active });
      },
    };

    updatePending();

    function disconnected() {
      generation += 1;
      joined = false;
      sending = false;
      resetRetry();
      if (disposed) return;
      setConnection(opened ? 'offline' : 'joining');
      setPeople([]);
      setPreviews({});
    }

    socket.on('disconnect', disconnected);
    socket.on('board:presence', ({ people }) => setPeople(people));
    socket.on('board:renamed', data => setBoard(current => current && {...current,title:data.title}));
    socket.on('board:removed', () => {queue.splice(0); updatePending(); joined=false; setConnection('offline'); setProblem('This board was deleted. Choose another board to continue.'); setFatalError('This board was deleted.'); onRemoved?.();});
    socket.on('connect_error', () => setConnection('offline'));
    socket.on('board:peer-left', ({ peer }) => setPreviews(current => {
      const next = { ...current }; delete next[peer]; return next;
    }));
    socket.on('board:preview', ({ peer, key, element }) => {
      setPreviews((current) => element
        ? { ...current, [peer]: { key, element } }
        : withoutPreview(current, peer, key));
    });
    socket.on('board:change', ({ element, peer, key }) => {
      setElements((current) => {
        const index = current.findIndex((item) => item.id === element.id);
        if (index === -1) return [...current, element];
        return current.map((item, itemIndex) => itemIndex === index ? element : item);
      });
      if (peer === socket.id) setPending((current) => current.filter((item) => item.key !== key));
      setPreviews((current) => withoutPreview(current, peer, key));
    });

    function join(id) {
      const attempt = generation;
      socket.timeout(6000).emit('board:join', {token:id,boardId}, (error, result) => {
        if (disposed || attempt !== generation) return;
        if (error || result?.retryable) {
          setConnection('offline');
          retryTimer = setTimeout(() => {
            retryTimer = undefined;
            if (socket.connected) join(id);
          }, 1800);
          return;
        }
        if (!result?.board) {
          setFatalError(result?.error ?? 'Could not open the board');
          return;
        }
        const snapshot = result.board;
        setBoard(snapshot);
        setElements(snapshot.elements);
        if (!opened) setCamera(readCamera(snapshot));
        opened = true;
        joined = true;
        setConnection('live');
        sendNext();
      });
    }

    Promise.resolve(room.token).then((id) => {
      if (disposed) return;
      socket.on('connect', () => {
        setConnection('joining');
        join(id);
      });
      socket.connect();
    }).catch((error) => { if (!disposed) setFatalError(error.message); });

    return () => {
      disposed = true;
      resetRetry();
      controls.current = null;
      socketRef.current = null;
      socket.disconnect();
    };
  }, [room.token, room.userId, boardId, queueKey, onRemoved]);

  useEffect(() => {
    if (!board?.publicId) return;
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(`whiteboard-camera:${board.publicId}`, JSON.stringify(camera));
      } catch {
        // Drawing and collaboration are available without local storage.
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [board?.publicId, camera]);

  function preview(key, element) {
    const socket = socketRef.current;
    if (!socket?.connected || connection !== 'live') return;
    if (element) socket.volatile.emit('board:preview', { key, element });
    else socket.emit('board:preview', { key, element: null });
  }

  function zoomAt(factor, anchor) {
    setCamera((current) => {
      const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, current.zoom * factor));
      const point = anchor ?? { x: surfaceSize.current.width / 2, y: surfaceSize.current.height / 2 };
      const ratio = zoom / current.zoom;
      return { zoom, x: point.x - (point.x - current.x) * ratio, y: point.y - (point.y - current.y) * ratio };
    });
  }

  const readOnly = room.archived || room.settings.whiteboardMode === 'disabled' || (room.settings.whiteboardMode === 'admins' && !['owner', 'admin'].includes(room.role));
  return (
    <BoardContext.Provider value={{
      board, elements, previews, pending, connection, people, problem, fatalError, camera,
      readOnly, saving:busy,
      preview, zoomAt,
      setCanvasSize: (width,height) => {surfaceSize.current={width,height};},
      pinchTo: (requested,world,screen) => {const zoom=Math.min(MAX_ZOOM,Math.max(MIN_ZOOM,requested));setCamera({zoom,x:screen.x-world.x*zoom,y:screen.y-world.y*zoom});},
      canUndo: !readOnly && connection === 'live' && !busy && history.undo.length > 0,
      canRedo: !readOnly && connection === 'live' && !busy && history.redo.length > 0,
      commit: (key, element) => !readOnly && controls.current?.enqueue('board:commit', { key, element }),
      undo: () => !readOnly && history.undo.length && controls.current?.history(history.undo.at(-1), false),
      redo: () => !readOnly && history.redo.length && controls.current?.history(history.redo.at(-1), true),
      panTo: (x, y) => setCamera((current) => ({ ...current, x, y })),
      panBy: (x, y) => setCamera((current) => ({ ...current, x: current.x + x, y: current.y + y })),
      resetView: () => setCamera({ x: 0, y: 0, zoom: 1 }),
    }}>
      {children}
    </BoardContext.Provider>
  );
}

// Context hooks share their provider module.
// eslint-disable-next-line react-refresh/only-export-components
export function useBoard() {
  return useContext(BoardContext);
}
