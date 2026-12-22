import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import VideoPlayer from "./VideoPlayer";
import StickyNotes from "./StickyNotes";
import NotesPanel from "./NotesPanel";
import { useVideo } from "./VideoContext";

import "./workbench.css";

/**
 * Video Workbench (proposal Module 4).
 *
 * Owns the shared state between the player, the note composer and the
 * discussion panel:
 *   - which recording version is active,
 *   - the notes returned by the API,
 *   - the current playback time so matching notes can be highlighted,
 *   - the member name used for new notes and replies.
 */
export default function Workbench({ initialRecording, currentUser = null, focusedNote = null, renderReviewHeading }) {
  const { api, canDiscuss, revision } = useVideo();
  const playerRef = useRef(null);

  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [cinemaMode, setCinemaMode] = useState(false);

  const recording = initialRecording;
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const author = currentUser?.name || "Member";
  const handleAuthorChange = () => {};
  const refreshNotes = useCallback(async () => {
    const data = await api.getRecordingNotes(recording.id);
    setNotes(data.notes || []); setError("");
    return data;
  }, [api, recording.id]);

  useEffect(() => {
    let stopped = false;
    let timer;
    async function poll() {
      try {
        const data = await api.getRecordingNotes(recording.id);
        if (!stopped) { setNotes(data.notes || []); setError(""); }
      } catch (err) { if (!stopped) setError(err.message); }
      finally {
        if (!stopped) { setLoading(false); timer = setTimeout(poll, document.hidden ? 60000 : 15000); }
      }
    }
    poll();
    return () => { stopped = true; clearTimeout(timer); };
  }, [api, recording.id, revision]);

  const handleSeek = useCallback(
    (seconds) => {
      const requested = Math.max(0, Number(seconds) || 0);
      const target = duration ? Math.min(requested, duration) : requested;
      const player = playerRef.current;
      if (player?.seekTo) player.seekTo(target, true);
      setCurrentTime(target);
    },
    [duration]
  );

  const allNotes = useMemo(
    () => notes.flatMap((note) => [note, ...(note.replies || [])]),
    [notes]
  );

  const activeNoteIds = useMemo(() => {
    if (!duration) return [];
    return allNotes
      .filter((note) => Math.abs((note.time || 0) - currentTime) <= 2.5)
      .map((note) => note.id);
  }, [allNotes, currentTime, duration]);

  const linked = focusedNote ? allNotes.find(note => note.id === focusedNote) : null;

  function toggleCinema() {
    setCinemaMode(enabled => !enabled);
  }

  const reviewHeading = renderReviewHeading?.(
    <button type="button" className="wb-button wb-cinema-button" onClick={toggleCinema}
      aria-label="Cinema mode" aria-pressed={cinemaMode} aria-keyshortcuts="T"
      title={cinemaMode ? "Exit cinema mode (T)" : "Cinema mode (T)"}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="2" y="5" width="20" height="14" rx="2" /><path d="m9 9-3 3 3 3m6-6 3 3-3 3" />
      </svg>
    </button>
  );
  const details = (reviewHeading || linked || error) && (
    <div className="wb-review-heading">
      {reviewHeading}
      {linked && <button className="wb-text-button wb-linked-note" type="button" onClick={() => {
        handleSeek(linked.time);
        document.querySelector(`[data-note-id="${linked.id}"]`)?.scrollIntoView({ block: 'nearest' });
      }}>Jump to linked note{linked.title ? `: ${linked.title}` : ''}</button>}
      {error && (
        <div className="wb-alert" role="alert">
          <strong>Could not reach the workbench API.</strong> {error}
        </div>
      )}
    </div>
  );

  return (
    <div className="video-workbench">
      <div className={`wb-review-layout${cinemaMode ? " is-cinema" : ""}`}>
        <div className="wb-review-media">
          <VideoPlayer
            playerRef={playerRef}
            currentTime={currentTime}
            duration={duration}
            recording={recording}
            cinemaMode={cinemaMode}
            onToggleCinema={toggleCinema}
            onTime={setCurrentTime}
            onDuration={setDuration}
            onSeek={handleSeek}
          />
          {details}
        </div>

        <div className="wb-review-rail" data-can-discuss={canDiscuss || undefined}>
          <NotesPanel
            notes={notes}
            loading={loading}
            hasRecording={Boolean(recording)}
            currentTime={currentTime}
            duration={duration}
            activeNoteIds={activeNoteIds}
            author={author}
            onAuthorChange={handleAuthorChange}
            onSeek={handleSeek}
            onRefresh={refreshNotes}
          />

          {canDiscuss ? (
            <StickyNotes
              currentTime={currentTime}
              recordingId={recording?.id}
              author={author}
              onNoteAdded={refreshNotes}
            />
          ) : (
            <p className="wb-hint wb-discussion-restricted">
              You can watch and read notes. Discussion is restricted by room settings.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
