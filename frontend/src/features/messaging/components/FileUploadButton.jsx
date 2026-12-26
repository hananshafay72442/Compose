import { useEffect, useId, useRef } from "react";
import { MAX_FILE_BYTES, FILE_SIZE_ERROR } from '../../../app/uploadLimits.js';

import LibraryIcon from '../../library/LibraryIcon';

const extensions = ["pdf", "doc", "docx", "ppt", "pptx", "xls", "xlsx", "txt", "csv", "png", "jpg", "jpeg"];

export default function FileUploadButton({ disabled, uploading, onUpload, onError, allowUploads = true, onChoose }) {
  const input = useRef(null);
  const menu = useRef(null);
  const trigger = useRef(null);
  const menuId = useId();
  function positionMenu() {
    if (!menu.current?.matches(':popover-open')) return;
    const anchor = trigger.current.getBoundingClientRect();
    menu.current.style.left = `${Math.max(8, Math.min(anchor.left, innerWidth - 256))}px`;
    menu.current.style.bottom = `${Math.max(8, innerHeight - anchor.top + 8)}px`;
  }
  useEffect(() => {
    window.addEventListener('resize', positionMenu); window.visualViewport?.addEventListener('resize', positionMenu);
    return () => { window.removeEventListener('resize', positionMenu); window.visualViewport?.removeEventListener('resize', positionMenu); };
  }, []);
  function choose(kind) { menu.current.hidePopover(); if (kind === 'device') input.current.click(); else onChoose?.(kind); }

  async function selectFile(event) {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;

    const extension = file.name.includes(".") ? file.name.split(".").at(-1).toLowerCase() : "";
    if (!extensions.includes(extension)) {
      onError("This file type is not allowed.");
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      onError(FILE_SIZE_ERROR);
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
      <button ref={trigger} type="button" className="rm-attach-button" aria-label={uploading ? "Uploading file" : "Attach file"} aria-busy={uploading || undefined} title={uploading ? "Uploading file…" : "Attach file"}
        disabled={disabled || uploading} popoverTarget={menuId} aria-haspopup="menu">
        {uploading ? <span className="rm-upload-spinner" aria-hidden="true" /> : (
          <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor"
            strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m9 13.5 5.1-5.1a2.2 2.2 0 0 1 3.1 3.1l-6.9 6.9a4 4 0 1 1-5.7-5.7l8-8a5.8 5.8 0 0 1 8.2 8.2l-8 8" />
          </svg>
        )}
      </button>
      <div ref={menu} id={menuId} popover="auto" className="rm-attach-menu" role="menu" aria-label="Attach or share"
        onToggle={event => {
          if ((event.newState || event.nativeEvent?.newState) !== 'open') return;
          positionMenu();
          const element = menu.current;
          element.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
        }} onKeyDown={event => {
          const buttons = [...menu.current.querySelectorAll('button:not(:disabled)')];
          const index = buttons.indexOf(document.activeElement);
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); buttons[(index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length]?.focus(); }
        }}>
        <button type="button" role="menuitem" disabled={!allowUploads} onClick={() => choose('device')}><LibraryIcon name="file" /><span>From device<small>{allowUploads ? 'Upload a file' : 'Device uploads are disabled'}</small></span></button>
        <button type="button" role="menuitem" onClick={() => choose('library')}><LibraryIcon name="folder" /><span>From library<small>Share a folder, file, link or note</small></span></button>
        <hr />
        <button type="button" role="menuitem" onClick={() => choose('announcement')}><LibraryIcon name="announcement" /><span>Announcement<small>Create new or share existing</small></span></button>
        <button type="button" role="menuitem" onClick={() => choose('deadline')}><LibraryIcon name="deadline" /><span>Deadline<small>Create new or share existing</small></span></button>
      </div>
    </>
  );
}
