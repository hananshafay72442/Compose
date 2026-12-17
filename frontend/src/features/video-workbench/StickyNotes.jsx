import { useState } from "react";
import { useVideo } from "./VideoContext";
import { formatTime } from "./utils/time";

/**
 * Note composer. The timestamp comes from the current playback position and
 * is stored as whole seconds (for example 540 for 09:00).
 */
export default function StickyNotes({
  currentTime,
  recordingId,
  author,
  onNoteAdded,
}) {
  const { api } = useVideo();
  const [values, setValues] = useState({ title: "", content: "", kind: "note" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function handleChange(event) {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    if (!recordingId) {
      setError("Load a YouTube video before adding a note.");
      return;
    }
    if (!author.trim()) {
      setError("Add your name so the discussion shows who posted.");
      return;
    }
    if (!values.content.trim()) {
      setError("Write a note or a question first.");
      return;
    }

    setBusy(true);
    try {
      const { note } = await api.createNote(recordingId, {
        author: author.trim(),
        title: values.title.trim(),
        content: values.content.trim(),
        kind: values.kind,
        time: Math.floor(currentTime),
      });
      setValues((current) => ({ ...current, title: "", content: "" }));
      await onNoteAdded?.(note);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="wb-card wb-composer" aria-labelledby="wb-composer-title">
      <div className="wb-card-head">
        <div>
          <h2 id="wb-composer-title">
            {values.kind === "question" ? "Ask at this moment" : "Add a note"}
          </h2>
        </div>
        <span className="wb-time-chip" title="Timestamp attached to this note">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3 2" />
          </svg>
          {formatTime(currentTime)}
        </span>
      </div>

      {!recordingId && (
        <p className="wb-empty-inline">
          Load a YouTube video above to enable timestamped notes.
        </p>
      )}

      <form className="wb-form" onSubmit={handleSubmit}>
        <fieldset className="wb-post-type">
          <legend className="wb-sr-only">Post as</legend>
          <label>
            <input type="radio" name="kind" value="note" checked={values.kind === "note"} onChange={handleChange} />
            <span>Note</span>
          </label>
          <label>
            <input type="radio" name="kind" value="question" checked={values.kind === "question"} onChange={handleChange} />
            <span>Question</span>
          </label>
        </fieldset>

        <label className="wb-field">
          <span>Title (optional)</span>
          <input
            name="title"
            type="text"
            value={values.title}
            onChange={handleChange}
            placeholder="Give your note a title"
            maxLength={200}
          />
        </label>

        <label className="wb-field">
          <span>{values.kind === "question" ? "Your question" : "Your note"}</span>
          <textarea
            name="content"
            value={values.content}
            onChange={handleChange}
            placeholder={values.kind === "question" ? "Ask about this moment…" : "Write a note about this moment…"}
            rows={3}
            maxLength={10000}
          />
        </label>

        {error && (
          <p className="wb-inline-error" role="alert">
            {error}
          </p>
        )}

        <div className="wb-composer-foot">
          <span className="wb-hint">Use @name to mention someone</span>
          <button
            className="wb-button wb-button-primary"
            type="submit"
            title={`Post ${values.kind} at ${formatTime(currentTime)}`}
            disabled={busy || !recordingId}
          >
            {busy
              ? "Posting…"
              : `Post ${values.kind}`}
          </button>
        </div>
      </form>
    </section>
  );
}
