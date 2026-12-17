import { useEffect, useId, useMemo, useRef, useState } from "react";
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
  const filterId = useId();
  const [showFilters, setShowFilters] = useState(false);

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
    const list = listRef.current;
    if (element && list.scrollHeight > list.clientHeight) {
      const viewport = list.getBoundingClientRect();
      const note = element.getBoundingClientRect();
      const offset = note.top < viewport.top
        ? note.top - viewport.top
        : Math.max(0, note.bottom - viewport.bottom);
      if (offset) list.scrollTop += offset;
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
          <h2 id="wb-notes-title">Notes &amp; discussion</h2>
          <p className="wb-hint" aria-live="polite">
            {notes.length} {notes.length === 1 ? "thread" : "threads"}
          </p>
        </div>
        <button
          type="button"
          className="wb-icon-button"
          aria-label={refreshing ? "Refreshing notes" : "Refresh notes"}
          title="Refresh notes"
          onClick={handleRefresh}
          disabled={!hasRecording || refreshing || loading}
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M20 5v6h-6m6 0a8 8 0 1 0-2 7" />
          </svg>
        </button>
      </div>

      {refreshError&&<p className="wb-inline-error" role="alert">{refreshError}</p>}
      <div className="wb-review-search" role="search">
        <label className="wb-review-search-field" data-search-field>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <circle cx="10.8" cy="10.8" r="5.8" /><path d="m15 15 4.2 4.2" />
          </svg>
          <span className="wb-sr-only">Search notes</span>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search notes"
          />
        </label>
        <button
          type="button"
          className="wb-icon-button"
          aria-label="Filter notes"
          aria-expanded={showFilters}
          aria-controls={filterId}
          data-active={authorFilter !== "all" || statusFilter !== "all" || undefined}
          title="Filter notes"
          onClick={() => setShowFilters(open => !open)}
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <path d="M4 7h6m4 0h6M4 17h10m4 0h2" /><circle cx="12" cy="7" r="2" /><circle cx="16" cy="17" r="2" />
          </svg>
        </button>
      </div>

      <div id={filterId} className="wb-filters" hidden={!showFilters}>
        <label className="wb-field">
          <span>Author</span>
          <select
            value={authorFilter}
            onChange={(event) => setAuthorFilter(event.target.value)}
          >
            <option value="all">All authors</option>
            {authors.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        </label>
        <label className="wb-field">
          <span>Status</span>
          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
          >
            <option value="all">All threads</option>
            <option value="open">Open ({openCount})</option>
            <option value="resolved">Resolved ({notes.length - openCount})</option>
          </select>
        </label>
        {filtersActive && (
          <button type="button" className="wb-text-button wb-clear-filters" onClick={clearFilters}>
            Clear filters
          </button>
        )}
      </div>

      {visibleNotes.length > 0 && <Timeline
        notes={visibleNotes}
        duration={duration}
        currentTime={currentTime}
        activeNoteIds={activeNoteIds}
        onSeek={onSeek}
      />}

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
          <div className="wb-empty wb-discussion-empty">
            <span className="wb-discussion-empty-icon" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                <path d="M15 15H9l-4 3v-3H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2zM10 19h6l4 2v-2a2 2 0 0 0 2-2V9M6 9h7m-7 3h4" />
              </svg>
            </span>
            <strong>No notes yet</strong>
            <p>
              Add a note or question at the current timestamp.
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
