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
  if (!duration) return null;

  const percent = (time) =>
    Math.min(100, Math.max(0, ((Number(time) || 0) / duration) * 100));

  return (
    <div className="wb-timeline-wrap">
      <div className="wb-timeline" aria-label="Note timeline">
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
              title={`${note.title || "Note"} · ${formatTime(note.time)}`}
              aria-label={`Jump to note at ${formatTime(note.time)}`}
            />
          );
        })}
      </div>
      <div className="wb-timeline-labels" aria-hidden="true">
        <span>0:00</span>
        <span>{formatTime(duration)}</span>
      </div>
    </div>
  );
}
