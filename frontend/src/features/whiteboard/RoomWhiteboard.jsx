import { useCallback, useRef, useState } from 'react';
import Menu from './NavBar/Menu.jsx';
import { LinkIcon, MinusIcon, PlusIcon } from './components/Icons.jsx';
import { BoardProvider, useBoard } from './context/BoardContext.jsx';
import { ToolProvider } from './context/ToolContext.jsx';
import { useClickOutside } from './hooks/useClickOutside.js';
import WhiteboardV2 from './WhiteboardV2.jsx';
import './whiteboard.css';

function ShareButton() {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const wrapper = useRef(null);
  const link = useRef(null);
  const timer = useRef(null);
  const close = useCallback(() => setOpen(false), []);
  useClickOutside(wrapper, close, open);

  async function copyLink() {
    const input = link.current;
    if (!input) return;
    input.select();
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(input.value);
      else if (!document.execCommand('copy')) return;
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      input.focus();
      input.select();
    }
  }

  return (
    <div className="share-wrap" ref={wrapper} onKeyDown={(event) => { if (event.key === 'Escape') close(); }}>
      <button type="button" className="primary-button" onClick={() => setOpen((current) => !current)} aria-expanded={open}>
        <LinkIcon size={17} /> <span>Share board</span>
      </button>
      {open && (
        <section className="share-panel" aria-label="Share board link">
          <h2>Share this board</h2>
          <p>Only members of this room can open this board.</p>
          <div className="copy-row">
            <input ref={link} aria-label="Board link" readOnly value={window.location.href}
              onFocus={(event) => event.target.select()} />
            <button type="button" className="primary-button" onClick={copyLink}>{copied ? 'Copied' : 'Copy'}</button>
          </div>
        </section>
      )}
    </div>
  );
}

function BoardHeader() {
  const { board, connection, people } = useBoard();
  const live = connection === 'live';
  return (
    <header className="board-header">
      <div className="board-name">
        <span className="board-mark" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor"
            strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 17c2.4 0 3.1-1.5 5.3-4.2L16.7 5l2.4 2.3-6 7.9c-1.9 2.5-4.8 3.9-8.1 3.9" />
          </svg>
        </span>
        <h1>{board?.title ?? 'Whiteboard'}</h1>
      </div>
      <div className="board-actions">
        <span className="presence" aria-live="polite" data-state={connection}>
          <span aria-hidden="true" />
          {live ? 'Connected' : board ? 'Reconnecting…' : 'Connecting…'}
        </span>
        {live && <span className="board-people" title={people.join(', ')} aria-label={`On the board: ${people.join(', ')}`}>
          {people.length} online
        </span>}
        {board && <ShareButton />}
      </div>
    </header>
  );
}

function Zoom() {
  const { camera, zoomAt, resetView } = useBoard();
  return (
    <div className="zoom" aria-label="Canvas zoom">
      <button type="button" aria-label="Zoom out" title="Zoom out (−)" onClick={() => zoomAt(1 / 1.2)} disabled={camera.zoom <= 0.1}>
        <MinusIcon size={17} />
      </button>
      <button type="button" className="zoom-value" aria-label="Reset view" title="Reset view (0)" onClick={resetView}>
        {Math.round(camera.zoom * 100)}%
      </button>
      <button type="button" aria-label="Zoom in" title="Zoom in (+)" onClick={() => zoomAt(1.2)} disabled={camera.zoom >= 4}>
        <PlusIcon size={17} />
      </button>
    </div>
  );
}

function Editor() {
  const { board, connection, problem, fatalError, readOnly } = useBoard();
  return (
    <div className="app">
      <WhiteboardV2 />
      <BoardHeader />
      {board && <><Menu /><Zoom /></>}
      {(problem || readOnly) && <p className="board-notice" role="status">{problem || "View only · Drawing is restricted by room settings."}</p>}
      {!board && (
        <section className="load-card" role={fatalError ? 'alert' : 'status'}>
          <h2>{fatalError ? 'Could not open the board' : 'Opening board…'}</h2>
          {fatalError && (
            <>
              <p>{fatalError}</p>
              <button type="button" className="primary-button" onClick={() => window.location.reload()}>Try again</button>
            </>
          )}
          {!fatalError && connection === 'offline' && <p>Waiting for the whiteboard server.</p>}
        </section>
      )}
    </div>
  );
}

export default function RoomWhiteboard({ room }) {
  return <div className="compose-whiteboard"><ToolProvider><BoardProvider room={room}><Editor /></BoardProvider></ToolProvider></div>;
}
