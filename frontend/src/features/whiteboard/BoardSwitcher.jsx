import { useRef, useState } from "react";
import { useBoard } from "./context/BoardContext";
import { useClickOutside } from "./hooks/useClickOutside";

export default function BoardSwitcher({
  catalog,
  selected,
  onChoose,
  onManage,
}) {
  const { saving } = useBoard();
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  useClickOutside(root, () => setOpen(false), open);
  return (
    <div
      className="board-switcher"
      ref={root}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          setOpen(false);
          root.current.querySelector("button")?.focus();
        }
      }}
    >
      <button
        type="button"
        className="board-title-button"
        disabled={saving}
        title={
          saving ? "Saving changes before switching boards" : selected.title
        }
        aria-label={`Choose whiteboard: ${selected.title}`}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <svg
          width="19"
          height="19"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          aria-hidden="true"
        >
          <path d="M4 4h16v13H4zm8 13v4m-4 0h8" />
        </svg>
        <span>{selected.title}</span>
        <svg
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden="true"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      {selected.canRename && (
        <button
          type="button"
          className="board-rename"
          disabled={saving}
          aria-label={`Rename ${selected.title}`}
          title="Rename board"
          onClick={() => onManage("rename", selected)}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            aria-hidden="true"
          >
            <path d="m15 4 5 5-11 11H4v-5ZM13 6l5 5" />
          </svg>
        </button>
      )}
      {open && (
        <section className="board-switcher-panel" aria-label="Room whiteboards">
          <div className="board-switcher-heading">
            <strong>Whiteboards</strong>
            <span>
              {catalog.boards.length} / {catalog.maxBoards}
            </span>
          </div>
          <div
            className="board-options"
            role="group"
            aria-label="Choose a board"
          >
            {catalog.boards.map((board) => (
              <div key={board.id}>
                <button
                  type="button"
                  aria-pressed={board.id === selected.id}
                  onClick={() => {
                    onChoose(board.id);
                    setOpen(false);
                  }}
                >
                  <span>{board.title}</span>
                  {board.id === selected.id && (
                    <span aria-hidden="true">✓</span>
                  )}
                </button>
                {board.canDelete && catalog.boards.length > 1 && (
                  <button
                    type="button"
                    aria-label={`Delete ${board.title}`}
                    title="Delete board"
                    onClick={() => {
                      setOpen(false);
                      onManage("delete", board);
                    }}
                  >
                    ×
                  </button>
                )}
              </div>
            ))}
          </div>
          <button
            type="button"
            className="board-add"
            disabled={!catalog.canCreate || saving}
            onClick={() => {
              setOpen(false);
              onManage("create");
            }}
          >
            + New whiteboard
          </button>
          {catalog.boards.length === catalog.maxBoards && (
            <p>Up to five boards per room.</p>
          )}
        </section>
      )}
    </div>
  );
}
