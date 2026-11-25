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
export default function Workbench({ initialRecording, currentUser = null, focusedNote = null }) {
  const { api, canDiscuss, revision } = useVideo();
  const playerRef = useRef(null);

  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const recording = initialRecording;
  const version = recording.version;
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

  const openCount = useMemo(
    () => notes.filter((note) => !note.resolved).length,
    [notes]
  );
  const linked = focusedNote ? allNotes.find(note => note.id === focusedNote) : null;

  return (
    <div className="video-workbench">
      {linked && <button className="wb-text-button" type="button" onClick={() => {
        handleSeek(linked.time);
        document.querySelector(`[data-note-id="${linked.id}"]`)?.scrollIntoView({ block: 'nearest' });
      }}>Jump to linked note{linked.title ? ` · ${linked.title}` : ''}</button>}
      <header className="wb-header">
        <div className="wb-header-copy">
          <p className="wb-eyebrow">Review together</p>
          <h2 className="wb-title">Video workbench</h2>
          <p className="wb-subtitle">
            Watch a recording and keep every question attached to the exact
            moment it belongs to.
          </p>
        </div>

        <div className="wb-header-status" aria-live="polite">
          {recording ? (
            <>
              <span className="wb-version-pill">Version {recording.version}</span>
              <span className="wb-status-text">
                {notes.length} {notes.length === 1 ? "thread" : "threads"} ·{" "}
                {openCount} open
              </span>
            </>
          ) : (
            <span className="wb-status-text">Load a recording to begin</span>
          )}
        </div>
      </header>

      {error && (
        <div className="wb-alert" role="alert">
          <strong>Could not reach the workbench API.</strong> {error}
        </div>
      )}

      <div className="wb-layout">
        <section className="wb-column" aria-label="Video and note composer">
          <VideoPlayer
            playerRef={playerRef}
            notes={notes}
            currentTime={currentTime}
            duration={duration}
            activeNoteIds={activeNoteIds}
            version={version}
            recording={recording}
            onTime={setCurrentTime}
            onDuration={setDuration}
            onSeek={handleSeek}
          />

          {canDiscuss ? <StickyNotes
            currentTime={currentTime}
            recordingId={recording?.id}
            author={author}
            onAuthorChange={handleAuthorChange}
            onNoteAdded={refreshNotes}
          /> : <p className="wb-hint">You can watch and read notes. Discussion is restricted by room settings.</p>}
        </section>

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
      </div>
    </div>
  );
}
