import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { api } from '../../../api.js';
import { newActionKey } from '../canvas/drawing.js';
import { useBoard } from '../context/BoardContext.jsx';
import { localMarks, parseLocal } from './local.js';
import { placeSketch, readGeneratedDrawing } from './plan.js';
import styles from './DrawChat.module.css';

function Spark() {
  return <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor"
    strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
    <path d="M10 4c1.2 6 2 7 8 8-6 1.2-6.8 2-8 8-1.2-6-2-6.8-8-8 6-1 6.8-2 8-8Z M19 2v6m-3-3h6m-3 12v4m-2-2h4"/>
  </svg>;
}

export default function DrawChat({ endpoint, meetingSocket }) {
  const board = useBoard();
  const latest = useRef(board);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState([]);
  const [prompt, setPrompt] = useState('');
  const panel = useRef(null);
  const input = useRef(null);
  const log = useRef(null);
  const active = useRef(null);

  useLayoutEffect(() => { latest.current = board; }, [board]);
  useLayoutEffect(() => {
    function stop() {
      active.current?.abort();
      active.current = null;
    }
    function cleared() {
      stop();
      setBusy(false);
      setMessages([]);
    }
    meetingSocket?.on('board:cleared', cleared);
    return () => {
      stop();
      meetingSocket?.off('board:cleared', cleared);
    };
  }, [meetingSocket, endpoint]);
  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages, busy, open]);

  function close() {
    active.current?.abort();
    active.current = null;
    setBusy(false);
    setOpen(false);
  }

  function add(message) {
    setMessages(history => [...history.slice(-19), message]);
  }

  async function draw(value) {
    const text = value.trim();
    if (!text || active.current || board.saving || board.readOnly || board.connection !== 'live') return;
    const request = new AbortController();
    active.current = request;
    setPrompt('');
    add({ user: true, text });
    try {
      const items = parseLocal(text);
      const local = items.length > 0;
      let marks;
      let legacy = false;
      if (local) {
        marks = localMarks(items);
      } else {
        setBusy(true);
        const data = await api(endpoint, { method: 'POST', body: { prompt: text }, signal: request.signal });
        ({ marks, legacy } = readGeneratedDrawing(data?.shapes));
      }
      if (request.signal.aborted) return;
      const current = latest.current;
      if (current.readOnly || current.connection !== 'live') throw new Error('Reconnect to the board and try again.');
      const { clientWidth: width, clientHeight: height } = panel.current.parentElement;
      const compact = width < 740 || height < 450;
      const sketch = placeSketch(marks, current, width, height, compact ? 0 : panel.current.offsetWidth + 20, local);
      current.commit(newActionKey(), sketch);
      let reply = local ? 'Drawn locally · No AI used' : 'Drawn with Groq';
      if (legacy) reply += ' · Restart the updated backend to enable AI fills.';
      add({ text: reply });
      if (compact) setOpen(false);
    } catch (error) {
      if (!request.signal.aborted) add({ text: error.message, error: true });
    } finally {
      if (active.current === request) {
        active.current = null;
        setBusy(false);
      }
    }
  }

  if (board.readOnly || board.connection !== 'live') return null;
  if (!open) return <button type="button" className={styles.launch} onClick={() => setOpen(true)}
    title="Draw with AI" aria-label="Draw with AI"><Spark /><span>Draw with AI</span></button>;
  return <aside className={styles.panel} ref={panel} aria-label="Drawing assistant"
    onKeyDown={event => { event.stopPropagation(); if (event.key === 'Escape') close(); }}>
    <header><Spark /><strong>Draw with AI</strong>
      <button type="button" onClick={close} aria-label="Close drawing assistant">
        <svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path d="m6 6 12 12M18 6 6 18"/>
        </svg>
      </button>
    </header>
    <div className={styles.log} ref={log} role="log" aria-label="Drawing requests">
      {!messages.length && <div className={styles.intro}>
        <strong>What should I draw?</strong>
        <p>Try a built-in sketch</p>
        {['Draw a tree', 'A house and a sun', 'Three purple stars'].map(example =>
          <button key={example} type="button" disabled={board.saving} onClick={() => draw(example)}>{example}</button>)}
      </div>}
      {messages.map((message, index) => <p key={index}
        className={message.user ? styles.user : message.error ? styles.error : styles.reply}>{message.text}</p>)}
      {busy && <p className={styles.reply}>Sketching with Groq…</p>}
    </div>
    <form onSubmit={event => { event.preventDefault(); draw(prompt); }}>
      <textarea ref={input} rows={2} maxLength={480} value={prompt} aria-label="Describe a drawing"
        placeholder="Describe a drawing…" onChange={event => setPrompt(event.target.value)}
        onKeyDown={event => {
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            draw(prompt);
          }
        }} />
      <button type="submit" aria-label="Draw" disabled={!prompt.trim() || busy || board.saving}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
          strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 20V4m-7 7 7-7 7 7"/></svg>
      </button>
    </form>
    <small>Only unrecognized prompts go to Groq.</small>
  </aside>;
}
