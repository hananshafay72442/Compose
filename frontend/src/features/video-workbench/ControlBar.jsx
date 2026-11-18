import { useRef, useState } from "react";
import { formatTime } from "./utils/time";

export default function ControlBar({
  notes,
  currentTime,
  duration,
  activeNoteIds = [],
  isPlaying,
  isMuted,
  isFull,
  onTogglePlay,
  onToggleMute,
  onToggleFull,
  onSeek,
}) {
  const trackRef = useRef(null);
  const [hovered, setHovered] = useState(null);

  const percent = (time) =>
    duration ? Math.min(100, Math.max(0, (time / duration) * 100)) : 0;
  // Keep the hover card inside the bar near the two ends.
  const cardLeft = (time) => Math.min(86, Math.max(14, percent(time)));

  function seekFromPointer(event) {
    if (!duration || !trackRef.current) return;
    const rect = trackRef.current.getBoundingClientRect();
    const fraction = (event.clientX - rect.left) / rect.width;
    onSeek(Math.min(duration, Math.max(0, fraction * duration)));
  }

  function handleTrackKeyDown(event) {
    if (!duration) return;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      onSeek(Math.max(0, currentTime - 5));
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      onSeek(Math.min(duration, currentTime + 5));
    }
  }

  return (
    <div className="wb-control-bar">
      <div
        ref={trackRef}
        className="wb-track"
        onClick={seekFromPointer}
        onKeyDown={handleTrackKeyDown}
        role="slider"
        tabIndex={0}
        aria-label="Playback position"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration || 0)}
        aria-valuenow={Math.round(currentTime || 0)}
        aria-valuetext={`${formatTime(currentTime)} of ${formatTime(duration)}`}
      >
        <div
          className="wb-track-progress"
          style={{ width: `${percent(currentTime)}%` }}
        />

        {duration > 0 &&
          notes.map((note) => {
            const isActive = activeNoteIds.includes(note.id);
            return (
              <button
                key={note.id}
                type="button"
                className={`wb-marker${isActive ? " is-active" : ""}`}
                style={{ left: `${percent(note.time)}%` }}
                onMouseEnter={() => setHovered(note)}
                onMouseLeave={() => setHovered(null)}
                onFocus={() => setHovered(note)}
                onBlur={() => setHovered(null)}
                onClick={(event) => {
                  event.stopPropagation();
                  onSeek(note.time);
                }}
                aria-label={`Jump to ${note.kind === "question" ? "question" : "note"} at ${formatTime(note.time)}`}
                title={`${note.title || "Note"} · ${formatTime(note.time)}`}
              />
            );
          })}

        {hovered && (
          <div
            className="wb-marker-card"
            style={{ left: `${cardLeft(hovered.time)}%` }}
            role="tooltip"
          >
            <strong>{hovered.title || "Note"}</strong>
            <p>{hovered.content}</p>
            <small>
              {formatTime(hovered.time)} · {hovered.author}
            </small>
          </div>
        )}
      </div>

      <div className="wb-control-row">
        <button type="button" className="wb-button wb-button-ghost" onClick={onTogglePlay}>
          {isPlaying ? "Pause" : "Play"}
        </button>
        <button type="button" className="wb-button wb-button-ghost" onClick={onToggleMute}>
          {isMuted ? "Unmute" : "Mute"}
        </button>
        <span className="wb-time-readout" aria-live="off">
          {formatTime(currentTime)} / {formatTime(duration)}
        </span>
        <button
          type="button"
          className="wb-button wb-button-ghost wb-fullscreen-button"
          onClick={onToggleFull}
        >
          {isFull ? "Exit fullscreen" : "Fullscreen"}
        </button>
      </div>
    </div>
  );
}
