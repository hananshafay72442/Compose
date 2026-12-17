import { useId, useState } from "react";
import MarkerPreview from "./MarkerPreview";
import { formatTime } from "./utils/time";

/**
 * A compact note timeline shown above the discussion list. Each marker is a
 * real button so keyboard users can jump to a timestamp too.
 */
export default function Timeline({
  notes,
  duration,
  currentTime,
  activeNoteIds = [],
  onSeek,
}) {
  const [hoveredId, setHoveredId] = useState(null);
  const [focusedId, setFocusedId] = useState(null);
  const tooltipId = useId();
  const preview = notes.find(note => note.id === (hoveredId ?? focusedId));
  if (!duration) return null;

  const percent = (time) =>
    Math.min(100, Math.max(0, ((Number(time) || 0) / duration) * 100));

  return (
    <div className="wb-timeline-wrap">
      <div className="wb-timeline" aria-label="Note timeline"
        onPointerLeave={() => setHoveredId(null)}
        onKeyDown={event => {
          if (event.key === "Escape") { setFocusedId(null); setHoveredId(null); }
        }}>
        <div
          className="wb-timeline-fill"
          style={{ width: `${percent(currentTime)}%` }}
          aria-hidden="true"
        />
        {notes.map((note) => {
          const isActive = activeNoteIds.includes(note.id);
          return (
            <button
              key={note.id}
              type="button"
              className={`wb-timeline-marker${isActive ? " is-active" : ""}`}
              style={{ left: `${percent(note.time)}%` }}
              onClick={() => onSeek(note.time)}
              aria-describedby={preview?.id === note.id ? tooltipId : undefined}
              onPointerEnter={() => setHoveredId(note.id)}
              onPointerLeave={event => {
                if (!event.relatedTarget?.closest?.('[role="tooltip"]')) setHoveredId(null);
              }}
              onFocus={event => {
                if (event.currentTarget.matches(":focus-visible")) setFocusedId(note.id);
              }}
              onBlur={() => setFocusedId(null)}
              aria-label={`Jump to note at ${formatTime(note.time)}`}
            />
          );
        })}
        {preview && <MarkerPreview id={tooltipId} note={preview} percent={percent(preview.time)} />}
      </div>
      <div className="wb-timeline-labels" aria-hidden="true">
        <span>0:00</span>
        <span>{formatTime(duration)}</span>
      </div>
    </div>
  );
}
