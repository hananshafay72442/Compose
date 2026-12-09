import { useEffect, useMemo, useRef, useState } from "react";
import NoteCard from "./NoteCard";
import Timeline from "./Timeline";

function flattenAuthors(notes) {
  return notes.flatMap((note) => [
    note.author,
    ...(note.replies || []).map((reply) => reply.author),
  ]);
}

function includesTerm(note, term) {
  if (!term) return true;
  const haystack = [
    note.title,
    note.content,
    note.author,
    ...(note.replies || []).flatMap((reply) => [
      reply.title,
      reply.content,
      reply.author,
    ]),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return haystack.includes(term.toLowerCase());
}

export default function NotesPanel({
  notes,
  loading,
  hasRecording,
  currentTime,
  duration,
  activeNoteIds,
  author,
  onAuthorChange,
  onSeek,
  onRefresh,
}) {
  const [authorFilter, setAuthorFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError,setRefreshError]=useState("");
  const listRef = useRef(null);

  const authors = useMemo(
    () => Array.from(new Set(flattenAuthors(notes).filter(Boolean))).sort(),
    [notes]
  );

  const openCount = useMemo(
    () => notes.filter((note) => !note.resolved).length,
    [notes]
  );

  const visibleNotes = useMemo(() => {
    return notes.filter((note) => {
      const authorMatches =
        authorFilter === "all" ||
        note.author === authorFilter ||
        (note.replies || []).some((reply) => reply.author === authorFilter);

      const statusMatches =
        statusFilter === "all" ||
        (statusFilter === "resolved" ? note.resolved : !note.resolved);

      return authorMatches && statusMatches && includesTerm(note, search.trim());
    });
  }, [notes, authorFilter, statusFilter, search]);

  const activeKey = activeNoteIds.join(",");

  useEffect(() => {
    if (!activeKey || !listRef.current) return;
    const firstActive = activeNoteIds[0];
    const element = listRef.current.querySelector(
      `[data-note-id="${firstActive}"]`
    );
    if (element) {
      element.scrollIntoView({ block: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }
    // activeKey intentionally tracks additions/removals of active notes.
  }, [activeKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const filtersActive =
    authorFilter !== "all" || statusFilter !== "all" || search.trim() !== "";

  async function handleRefresh() {
    setRefreshing(true);
    try {
      setRefreshError("");await onRefresh?.();
    } catch(error){setRefreshError(error.message||"Could not refresh discussion.");} finally {
      setRefreshing(false);
    }
  }

  function clearFilters() {
    setAuthorFilter("all");
    setStatusFilter("all");
    setSearch("");
  }

  return (
    <aside className="wb-card wb-notes-panel" aria-labelledby="wb-notes-title">
      <div className="wb-card-head">
        <div>
          <p className="wb-eyebrow">Shared panel</p>
          <h2 id="wb-notes-title">Notes &amp; discussion</h2>
        </div>
        <button
          type="button"
          className="wb-button wb-button-ghost wb-button-small"
          onClick={handleRefresh}
          disabled={!hasRecording || refreshing || loading}
        >
          {refreshing ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      {refreshError&&<p className="wb-inline-error" role="alert">{refreshError}</p>}
      <div className="wb-notes-summary" aria-live="polite">
        <span>
          {notes.length} {notes.length === 1 ? "thread" : "threads"}
        </span>
        <span>{openCount} open</span>
        <span>{notes.length - openCount} resolved</span>
      </div>

      <div className="wb-filters" role="search">
        <label className="wb-field wb-search-field">
          <span>Search notes</span>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search text, author or title"
          />
        </label>

        <label className="wb-field">
          <span>Author</span>
          <select
            value={authorFilter}
            onChange={(event) => setAuthorFilter(event.target.value)}
          >
            <option value="all">All authors</option>
            {authors.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>

        <label className="wb-field">
          <span>Status</span>
          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
          >
            <option value="all">All threads</option>
            <option value="open">Open</option>
            <option value="resolved">Resolved</option>
          </select>
        </label>

        {filtersActive && (
          <button
            type="button"
            className="wb-text-button wb-clear-filters"
            onClick={clearFilters}
          >
            Clear filters
          </button>
        )}
      </div>

      <Timeline
        notes={visibleNotes}
        duration={duration}
        currentTime={currentTime}
        activeNoteIds={activeNoteIds}
        onSeek={onSeek}
      />

      <div className="wb-notes-list" ref={listRef}>
        {!hasRecording && (
          <div className="wb-empty">
            <strong>No YouTube video loaded</strong>
            <p>Load a video to see and add timestamped notes.</p>
          </div>
        )}

        {hasRecording && loading && (
          <div className="wb-empty">
            <strong>Loading discussion…</strong>
          </div>
        )}

        {hasRecording && !loading && notes.length === 0 && (
          <div className="wb-empty">
            <strong>No notes yet</strong>
            <p>
              Pause at an important moment and add the first note or question
              from the composer.
            </p>
          </div>
        )}

        {hasRecording && !loading && notes.length > 0 && visibleNotes.length === 0 && (
          <div className="wb-empty">
            <strong>No threads match these filters</strong>
            <p>Clear the filters to see the full discussion.</p>
          </div>
        )}

        {visibleNotes.map((note) => (
          <NoteCard
            key={note.id}
            note={note}
            active={activeNoteIds.includes(note.id)}
            author={author}
            onAuthorChange={onAuthorChange}
            onSeek={onSeek}
            onRefresh={onRefresh}
          />
        ))}
      </div>
    </aside>
  );
}
