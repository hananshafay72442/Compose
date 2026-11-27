import { useRef } from "react";

const extensions = ["pdf", "doc", "docx", "ppt", "pptx", "xls", "xlsx", "txt", "csv", "png", "jpg", "jpeg"];

export default function FileUploadButton({ disabled, uploading, onUpload, onError }) {
  const input = useRef(null);

  async function selectFile(event) {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;

    const extension = file.name.includes(".") ? file.name.split(".").at(-1).toLowerCase() : "";
    if (!extensions.includes(extension)) {
      onError("This file type is not allowed.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      onError("Files must be 10 MB or smaller.");
      return;
    }

    onError("");
    try {
      await onUpload(file);
    } catch (error) {
      onError(error.message);
    }
  }

  return (
    <>
      <input ref={input} hidden type="file"
        accept={extensions.map((extension) => `.${extension}`).join(",")} onChange={selectFile} />
      <button type="button" className="rm-attach-button" aria-label={uploading ? "Uploading file" : "Attach file"} aria-busy={uploading || undefined} title={uploading ? "Uploading file…" : "Attach file"}
        disabled={disabled || uploading} onClick={() => input.current.click()}>
        {uploading ? <span className="rm-upload-spinner" aria-hidden="true" /> : (
          <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor"
            strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m9 13.5 5.1-5.1a2.2 2.2 0 0 1 3.1 3.1l-6.9 6.9a4 4 0 1 1-5.7-5.7l8-8a5.8 5.8 0 0 1 8.2 8.2l-8 8" />
          </svg>
        )}
      </button>
    </>
  );
}
