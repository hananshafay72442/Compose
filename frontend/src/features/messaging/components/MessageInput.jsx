import { useState } from "react";
import FileUploadButton from "./FileUploadButton";

export default function MessageInput({ disabled, uploading, allowUploads, onSend, onUpload }) {
  const [body, setBody] = useState("");
  const [fileError, setFileError] = useState("");
  const trimmed = body.trim();

  function submit(event) {
    event.preventDefault();
    if (disabled || !trimmed) return;
    onSend(trimmed);
    setBody("");
  }

  async function upload(file) {
    await onUpload(file, trimmed);
    // Preserve text entered while the upload was running.
    setBody((draft) => draft === body ? "" : draft);
  }

  return (
    <form className="rm-composer" onSubmit={submit}>
      {fileError && <p className="rm-composer-error" role="alert">{fileError}</p>}
      <div className="rm-compose-row">
        {allowUploads && <FileUploadButton disabled={disabled} uploading={uploading} onUpload={upload}
          onError={setFileError} />}
        <textarea aria-label="Message" rows="2" placeholder="Write a message…" value={body}
          maxLength={2000} disabled={disabled} onChange={(event) => setBody(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              event.currentTarget.form.requestSubmit();
            }
          }} />
        <button type="submit" className="rm-send-button" disabled={disabled || !trimmed}>Send</button>
      </div>
      <small className="rm-composer-hint">{allowUploads ? 'Enter to send · Shift + Enter for a new line · Files up to 10 MB' : 'Enter to send · Shift + Enter for a new line · File sharing is disabled'}</small>
    </form>
  );
}
