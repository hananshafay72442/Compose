import DrawChat from "./assistant/DrawChat.jsx";
import { useCallback, useEffect, useRef, useState } from "react";
import Menu from "./NavBar/Menu.jsx";
import { useSearchParams } from "react-router";
import { api } from "../../api";
import Modal from "../../components/Modal";
import BoardSwitcher from "./BoardSwitcher";
import { LinkIcon } from "./components/Icons.jsx";
import BoardZoom from "./BoardZoom.jsx";
import { BoardProvider, useBoard } from "./context/BoardContext.jsx";
import { ToolProvider } from "./context/ToolContext.jsx";
import { useClickOutside } from "./hooks/useClickOutside.js";
import WhiteboardV2 from "./WhiteboardV2.jsx";
import "./whiteboard.css";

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
      if (navigator.clipboard?.writeText)
        await navigator.clipboard.writeText(input.value);
      else if (!document.execCommand("copy")) return;
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      input.focus();
      input.select();
    }
  }

  return (
    <div
      className="share-wrap"
      ref={wrapper}
      onKeyDown={(event) => {
        if (event.key === "Escape") close();
      }}
    >
      <button
        type="button"
        className="primary-button"
        aria-label="Share board"
        title="Share board"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
      >
        <LinkIcon size={17} /> <span>Share board</span>
      </button>
      {open && (
        <section className="share-panel" aria-label="Share board link">
          <h2>Share this board</h2>
          <p>Only members of this room can open this board.</p>
          <div className="copy-row">
            <input
              ref={link}
              aria-label="Board link"
              readOnly
              value={window.location.href}
              onFocus={(event) => event.target.select()}
            />
            <button type="button" className="primary-button" onClick={copyLink}>
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

function BoardHeader({ switcher }) {
  const { board, connection, people } = useBoard();
  const [showPeople, setShowPeople] = useState(false);
  const ref = useRef(null);
  useClickOutside(ref, () => setShowPeople(false), showPeople);
  return (
    <header className="board-header">
      {switcher}
      <div className="board-actions">
        {connection === "live" ? (
          <div className="board-presence-wrap" ref={ref}>
            <button
              type="button"
              className="board-people"
              aria-label={`${people.length} online on this board`}
              aria-expanded={showPeople}
              onClick={() => setShowPeople(!showPeople)}
            >
              <span className="board-person-mark" aria-hidden="true">
                {people[0]
                  ?.split(/\s+/)
                  .map((w) => w[0])
                  .join("")
                  .slice(0, 2) || "•"}
              </span>
              <span>{people.length} online</span>
            </button>
            {showPeople && (
              <section
                className="board-people-panel"
                aria-label="People on this board"
              >
                <strong>On this board</strong>
                <ul>
                  {people.map((name, index) => (
                    <li key={`${name}:${index}`}>{name}</li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        ) : (
          <span className="board-reconnecting" role="status">
            {board ? "Reconnecting…" : "Opening…"}
          </span>
        )}
        {board && <ShareButton />}
      </div>
    </header>
  );
}

function Editor({ switcher, inMeeting, autoFit, drawEndpoint }) {
  const { board, connection, problem, fatalError, readOnly } = useBoard();
  return (
    <div className="app">
      <WhiteboardV2 />
      <BoardHeader switcher={switcher} />
      {board && (
        <>
          <Menu />
          {connection === "live" && !readOnly && <DrawChat endpoint={drawEndpoint} />}
          <BoardZoom fitControl={inMeeting} autoFit={autoFit} />
        </>
      )}
      {(problem || readOnly) && (
        <p className="board-notice" role="status">
          {problem || "View only · Drawing is restricted by room settings."}
        </p>
      )}
      {!board && (
        <section className="load-card" role={fatalError ? "alert" : "status"}>
          <h2>{fatalError ? "Could not open the board" : "Opening board…"}</h2>
          {fatalError && (
            <>
              <p>{fatalError}</p>
              <button
                type="button"
                className="primary-button"
                onClick={() => window.location.reload()}
              >
                Try again
              </button>
            </>
          )}
          {!fatalError && connection === "offline" && (
            <p>Waiting for the whiteboard server.</p>
          )}
        </section>
      )}
    </div>
  );
}

export default function RoomWhiteboard({ room, revision, inMeeting, presentedBoardId, autoFit }) {
  const [params, setParams] = useSearchParams();
  const [catalog, setCatalog] = useState(null),
    [error, setError] = useState(""),
    [dialog, setDialog] = useState(null),
    [busy, setBusy] = useState(false);
  const path = `/room/${encodeURIComponent(room.token)}/whiteboards`;
  const load = useCallback(async () => {
    try {
      const data = await api(path);
      setCatalog(data);
      setError("");
    } catch (err) {
      setError(err.message);
    }
  }, [path]);
  useEffect(() => {
    const controller = new AbortController();
    const fetchBoards = async () => {
      try {
        const data = await api(path, { signal: controller.signal });
        if (!controller.signal.aborted) {
          setCatalog(data);
          setError("");
        }
      } catch (err) {
        if (!controller.signal.aborted) setError(err.message);
      }
    };
    fetchBoards();
    const timer = setInterval(() => {
      if (!document.hidden) fetchBoards();
    }, 15000);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [path, revision]);
  const requested = Number(params.get("whiteboard"));
  const selected = presentedBoardId
    ? catalog?.boards.find((row) => row.id === presentedBoardId)
    : catalog?.boards.find((row) => row.id === requested) || catalog?.boards[0];
  useEffect(() => {
    if (!presentedBoardId && selected && String(selected.id) !== params.get("whiteboard"))
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          next.set("whiteboard", selected.id);
          return next;
        },
        { replace: true, preventScrollReset: true },
      );
  }, [selected, presentedBoardId, params, setParams]);
  function choose(id) {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.set("whiteboard", id);
        return next;
      },
      { preventScrollReset: true },
    );
  }
  function manage(type, board) {
    setError("");
    setDialog({
      type,
      board,
      title:
        type === "create"
          ? `Whiteboard ${catalog.boards.length + 1}`
          : board.title,
    });
  }
  async function save(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await api(
        dialog.type === "create" ? path : `${path}/${dialog.board.id}`,
        {
          method:
            dialog.type === "create"
              ? "POST"
              : dialog.type === "delete"
                ? "DELETE"
                : "PATCH",
          body:
            dialog.type === "delete"
              ? undefined
              : { title: dialog.title.trim() },
        },
      );
      const data = await api(path);
      setCatalog(data);
      setDialog(null);
      if (dialog.type === "create") choose(result.id);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="compose-whiteboard">
      <ToolProvider>
        {selected ? (
          <BoardProvider
            key={selected.id}
            room={room}
            boardId={selected.id}
            onRemoved={load}
          >
            <Editor
              drawEndpoint={`${path}/${selected.id}/suggest`}
              inMeeting={inMeeting}
              autoFit={autoFit}
              switcher={
                presentedBoardId ? <div className="board-name"><h1>{selected.title}</h1></div> : <BoardSwitcher
                  catalog={catalog}
                  selected={selected}
                  onChoose={choose}
                  onManage={manage}
                />
              }
            />
          </BoardProvider>
        ) : (
          <div
            className="board-catalog-loading"
            role={error ? "alert" : "status"}
          >
            {error || (catalog && presentedBoardId ? "This room whiteboard is no longer available." : "Opening whiteboards…")}
            {error && (
              <button type="button" onClick={load}>
                Try again
              </button>
            )}
          </div>
        )}
        {error && selected && !dialog && (
          <p className="board-notice" role="alert">
            {error}
          </p>
        )}
        {dialog && (
          <Modal
            title={
              dialog.type === "delete"
                ? "Delete whiteboard"
                : dialog.type === "create"
                  ? "New whiteboard"
                  : "Rename whiteboard"
            }
            busy={busy}
            onClose={() => {
              setDialog(null);
              setError("");
            }}
          >
            <form className="board-name-form" onSubmit={save}>
              {dialog.type === "delete" ? (
                <p>
                  Delete “{dialog.board.title}” and its drawings? This cannot be
                  undone.
                </p>
              ) : (
                <label>
                  Board name
                  <input
                    required
                    maxLength={80}
                    value={dialog.title}
                    disabled={busy}
                    onChange={(event) =>
                      setDialog({ ...dialog, title: event.target.value })
                    }
                  />
                </label>
              )}
              {error && <p role="alert">{error}</p>}
              <div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setDialog(null);
                    setError("");
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="primary-button"
                  disabled={
                    busy || (dialog.type !== "delete" && !dialog.title.trim())
                  }
                >
                  {busy
                    ? "Saving…"
                    : dialog.type === "delete"
                      ? "Delete board"
                      : dialog.type === "create"
                        ? "Create board"
                        : "Save name"}
                </button>
              </div>
            </form>
          </Modal>
        )}
      </ToolProvider>
    </div>
  );
}
