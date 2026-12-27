import { useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState } from 'react';
import { chatKey, readDraft, saveDraft } from '../chatCache';
import { FILE_SIZE_LABEL } from '../../../app/uploadLimits.js';
import { attachmentError, clipboardImage, isChatImage } from '../chatAttachments';
import LibraryIcon from '../../library/LibraryIcon';
import { ImageViewer } from './ChatImage';
import FileUploadButton from './FileUploadButton';
import MessageAvatar from './MessageAvatar';
import ReplyPreview from './ReplyPreview';
import MessageText from './MessageText';
import MessageFormattingGuide from './MessageFormattingGuide';
import { replyPreview, selectedMentions } from '../mentions';

import ScheduledMessages from './ScheduledMessages';
import ShareDialog from '../../sharing/ShareDialog';

export default function MessageInput({ room, group, onShared, disabled, uploading, allowUploads = true, onSend, onUpload, members = [], replyTo, onClearReply, onReplyUsed, scheduleRoot, onScheduled }) {
  const key = chatKey(room.userId, room.id, group.id);
  const [draft] = useState(() => readDraft(key));
  const [body, setBody] = useState(draft.body);
  const [schedule, setSchedule] = useState(false);
  const [shareKind, setShareKind] = useState(null);
  const [fileError, setFileError] = useState('');
  const [image, setImage] = useState(null);
  const [formatting, setFormatting] = useState(false);
  const [preview, setPreview] = useState(false);
  const [caret, setCaret] = useState(0);
  const [active, setActive] = useState(0);
  const [dismissed, setDismissed] = useState(false);
  const input = useRef(null);
  const formattingSelection = useRef(null);
  const listId = useId();
  const previewId = useId();
  const trimmed = body.trim();
  const sendDisabled = disabled || (image ? uploading || !allowUploads : !trimmed);
  const match = body.slice(0, caret).match(/(?:^|[\s*_~])@([^\s@*_~]*)$/);
  const suggestions = match && !dismissed && !disabled
    ? members.filter(member => member.name.toLocaleLowerCase().includes(match[1].toLocaleLowerCase())).slice(0, 6) : [];
  const selected = Math.min(active, suggestions.length - 1);
  const [taggedMembers, setTaggedMembers] = useState(() => members.filter(member => draft.mentionIds.includes(member.id)));

  useEffect(() => {
    saveDraft(key, body, taggedMembers);
  }, [key, body, taggedMembers]);

  useLayoutEffect(() => {
    const field = input.current;
    field.style.height = 'auto';
    field.style.height = `${field.scrollHeight}px`;
    if (formattingSelection.current) {
      field.setSelectionRange(...formattingSelection.current);
      formattingSelection.current = null;
    }
  }, [body]);

  useEffect(() => {
    const field = input.current;
    let width = field.clientWidth;
    const observer = new ResizeObserver(() => {
      if (field.clientWidth === width) return;
      width = field.clientWidth;
      field.style.height = 'auto';
      field.style.height = `${field.scrollHeight}px`;
    });
    observer.observe(field);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!disabled) input.current?.focus({ preventScroll: true });
  }, [disabled]);

  useEffect(() => { if (replyTo) input.current?.focus(); }, [replyTo]);

  function context() {
    const mentions = selectedMentions(trimmed, taggedMembers);
    return { replyToId: replyTo?.id || null, replyTo: replyPreview(replyTo), mentions,
      mentionIds: mentions.map(member => member.userId) };
  }

  function submit(event) {
    event.preventDefault();
    if (sendDisabled) return;
    if (image) { upload(image); return; }
    onSend(trimmed, context());
    onReplyUsed?.(replyTo?.id);
    setBody(''); setTaggedMembers([]); setCaret(0); setDismissed(false); setFileError('');
  }

  async function upload(file) {
    const sentReplyId = replyTo?.id;
    setFileError('');
    try {
      await onUpload(file, trimmed, context());
    } catch (error) {
      setFileError(error.message);
      return;
    }
    setImage(null);
    setFileError('');
    // Preserve text or a different reply selected while the upload was running.
    setBody(draft => draft === body ? '' : draft);
    onReplyUsed?.(sentReplyId);
  }

  function chooseFile(file) {
    const error = attachmentError(file);
    if (error || !allowUploads) { setFileError(error || 'Device uploads are disabled.'); return; }
    if (disabled || uploading || image) return;
    setFileError('');
    if (!isChatImage(file)) { upload(file); return; }
    setImage(file);
    setDismissed(true);
    input.current?.focus({ preventScroll: true });
  }

  // Also accept Ctrl/Cmd+V after clicking the timeline. Leave other editors and dialogs alone.
  const pasteImage = useEffectEvent(event => {
    const field = input.current;
    const chat = field.closest('.room-messaging');
    const target = event.target;
    if (event.defaultPrevented || disabled || !field.getClientRects().length || document.querySelector('dialog[open]')) return;
    if (target !== field && target !== document.body &&
        (!chat?.contains(target) || target.closest('input, textarea, [contenteditable]'))) return;
    try {
      const file = clipboardImage(event.clipboardData);
      if (!file) return;
      event.preventDefault();
      if (uploading || image) { setFileError('Send or remove the current attachment first.'); return; }
      chooseFile(file);
    } catch (error) {
      event.preventDefault();
      setFileError(error.message);
    }
  });
  useEffect(() => {
    const paste = event => pasteImage(event);
    document.addEventListener('paste', paste);
    return () => document.removeEventListener('paste', paste);
  }, []);

  function chooseMember(member) {
    if (!match) return;
    const existing = selectedMentions(body, taggedMembers);
    if (existing.length >= 20 && !existing.some(row => row.userId === member.id)) {
      setFileError('Tag up to 20 room members per message.'); return;
    }
    const start = caret - match[1].length - 1;
    const inserted = `@${member.name}${/^[*_~]/.test(body.slice(caret)) ? '' : ' '}`;
    const next = body.slice(0, start) + inserted + body.slice(caret);
    if (next.length > 2000) { setFileError('Messages can be at most 2000 characters.'); return; }
    setBody(next); setCaret(start + inserted.length); setDismissed(true); setActive(0);
    setTaggedMembers(previous => [...previous.filter(row => row.id !== member.id), member]);
    requestAnimationFrame(() => { input.current?.focus(); input.current?.setSelectionRange(start + inserted.length, start + inserted.length); });
  }

  function keyDown(event) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Enter' && window.matchMedia('(max-width: 800px), (pointer: coarse)').matches) return;
    if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && ['b', 'i'].includes(event.key.toLowerCase())) {
      event.preventDefault();
      const field = event.currentTarget, marker = event.key.toLowerCase() === 'b' ? '**' : '__';
      const start = field.selectionStart, end = field.selectionEnd;
      const unwrap = body.slice(start - 2, start) === marker && body.slice(end, end + 2) === marker;
      const next = unwrap ? body.slice(0, start - 2) + body.slice(start, end) + body.slice(end + 2)
        : body.slice(0, start) + marker + body.slice(start, end) + marker + body.slice(end);
      if (next.length > 2000) { setFileError('Messages can be at most 2000 characters.'); return; }
      const offset = unwrap ? -2 : 2;
      formattingSelection.current = [start + offset, end + offset];
      setBody(next); setCaret(end + offset); setDismissed(true);
      return;
    }
    if (suggestions.length) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault(); setActive((selected + (event.key === 'ArrowDown' ? 1 : -1) + suggestions.length) % suggestions.length); return;
      }
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setDismissed(true); return; }
      if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); chooseMember(suggestions[selected]); return; }
    }
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); event.currentTarget.form.requestSubmit(); }
  }

  return <><form className="rm-composer" onSubmit={submit}>
    {fileError && <p className="rm-composer-error" role="alert">{fileError}</p>}
    {preview && trimmed && <div className="rm-draft-preview" id={previewId} aria-label="Message preview">
      <small>Preview</small><MessageText body={body} mentions={selectedMentions(body, taggedMembers)} userId={room.userId} />
    </div>}
    <div className="rm-compose-shell">
      {replyTo && <div className="rm-reply-composer">
        <ReplyPreview reply={replyTo} />
        <button type="button" aria-label="Cancel reply" onClick={() => { onClearReply?.(); input.current?.focus(); }}>×</button>
      </div>}
      {image && <ImageDraft file={image} uploading={uploading} onRemove={() => {
        setImage(null); setFileError(''); input.current?.focus();
      }} />}
      <div className="rm-compose-row">
        <FileUploadButton disabled={disabled || Boolean(image)} uploading={uploading} allowUploads={allowUploads} onChoose={setShareKind} onFile={chooseFile} />
        <div className="rm-input-wrap">
          {suggestions.length > 0 && <ul className="rm-mention-menu" id={listId} role="listbox" aria-label="Room members">
            {suggestions.map((member, index) => <li key={member.id} id={`${listId}-${member.id}`} role="option" aria-selected={index === selected}
              onMouseDown={event => event.preventDefault()} onClick={() => chooseMember(member)}>
              <MessageAvatar avatar={member.avatar} name={member.name} /><span>{member.name}</span>
            </li>)}
          </ul>}
          <textarea ref={input} aria-label="Message" rows="1" enterKeyHint="enter" placeholder={image ? "Add a caption…" : "Write a message…"} value={body} role="combobox"
            aria-autocomplete="list" aria-expanded={suggestions.length > 0} aria-controls={suggestions.length ? listId : undefined}
            aria-activedescendant={suggestions.length ? `${listId}-${suggestions[selected].id}` : undefined}
            maxLength={2000} disabled={disabled} onChange={event => {
              setBody(event.target.value); setCaret(event.target.selectionStart); setActive(0); setDismissed(false);
            }} onSelect={event => setCaret(event.target.selectionStart)} onKeyDown={keyDown} />
        </div>
        <button type="button" className="rm-schedule-button" disabled={Boolean(image)} aria-label="Schedule a message" title="Schedule a message"
          onClick={() => setSchedule(true)}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
            strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5v5l3 2" /></svg>
        </button>
        <button type="submit" className="rm-send-button" disabled={sendDisabled} aria-label="Send" title="Send">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
            strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m4 4 17 8-17 8 3-8-3-8Zm3 8h8" /></svg>
        </button>
      </div>
    </div>
    <div className="rm-composer-footer">
      <small className="rm-composer-hint"><span className="rm-key-hint">Enter to send · Shift + Enter for a new line · </span>@ to tag a member{allowUploads ? ` · Files up to ${FILE_SIZE_LABEL}` : ' · Device uploads are disabled'}</small>
      <div><button type="button" className="rm-format-button" disabled={!trimmed} aria-pressed={preview} aria-controls={preview && trimmed ? previewId : undefined} onClick={() => setPreview(value => !value)}>Preview</button>
        <button type="button" className="rm-format-button" aria-haspopup="dialog" onClick={() => setFormatting(true)}>Formatting</button></div>
    </div>
  </form>
    {formatting && <MessageFormattingGuide onClose={() => setFormatting(false)} />}
    {shareKind && <ShareDialog room={room} group={group} initialKind={shareKind} draft={trimmed} context={context()} onClose={() => { setShareKind(null); input.current?.focus({ preventScroll: true }); }} onSent={message => { onShared?.(message); onReplyUsed?.(replyTo?.id); setBody(''); setTaggedMembers([]); setCaret(0); setFileError(''); }} />}
    {schedule && <ScheduledMessages root={scheduleRoot} draft={trimmed} context={context()} canSchedule={!disabled}
      onClose={() => setSchedule(false)} onScheduled={() => {
        setSchedule(false); onReplyUsed?.(replyTo?.id);
        setBody(''); setTaggedMembers([]); setCaret(0); setFileError(''); onScheduled();
      }} />}
  </>;
}

function ImageDraft({ file, uploading, onRemove }) {
  const preview = useRef(null);
  const [fullSize, setFullSize] = useState(null);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    preview.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return <div className="rm-image-draft">
    <button className="rm-image-inspect" type="button" aria-label="Preview image before sending" aria-haspopup="dialog"
      onClick={() => setFullSize(preview.current.src)}>
      <img ref={preview} alt="Image to send" />
    </button>
    {fullSize && <ImageViewer url={fullSize} name={file.name} onClose={() => setFullSize(null)} />}
    <span>{file.name}</span>
    <button type="button" aria-label="Remove image" disabled={uploading} onClick={onRemove}>
      <LibraryIcon name="close" size={20} />
    </button>
  </div>;
}
