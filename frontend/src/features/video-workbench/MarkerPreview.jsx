import MathText from "../equations/MathText";
import { noteText } from "./utils/noteText";
import { formatTime } from "./utils/time";

export default function MarkerPreview({ id, note, percent, compact = false }) {
  return (
    <div
      id={id}
      className={compact ? "wb-cinema-marker-preview" : "wb-player-marker-tooltip"}
      role="tooltip"
      style={{ "--marker-position": `${percent}%` }}
    >
      <strong><MathText text={note.title || (note.kind === "question" ? "Question" : "Note")} /></strong>
      <p><MathText text={noteText(note.content)} /></p>
      <small>{formatTime(note.time)} · {note.author}</small>
    </div>
  );
}
