import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import FileUploadButton from './FileUploadButton';
import MessageAvatar from './MessageAvatar';
import ReplyPreview from './ReplyPreview';
import { replyPreview, selectedMentions } from '../mentions';

import ScheduledMessages from './ScheduledMessages';
import ShareDialog from '../../sharing/ShareDialog';

export default function MessageInput({ room, group, onShared, disabled, uploading, allowUploads, onSend, onUpload, members = [], replyTo, onClearReply, onReplyUsed, scheduleRoot, onScheduled }) {
  const [body, setBody] = useState('');
  const [schedule, setSchedule] = useState(false);
  const [shareKind, setShareKind] = useState(null);
  const [fileError, setFileError] = useState('');
  const [caret, setCaret] = useState(0);
  const [active, setActive] = useState(0);
  const [dismissed, setDismissed] = useState(false);
  const input = useRef(null);
  const listId = useId();
  const trimmed = body.trim();
  const match = body.slice(0, caret).match(/(?:^|\s)@([^\s@]*)$/);
  const suggestions = match && !dismissed && !disabled
    ? members.filter(member => member.name.toLocaleLowerCase().includes(match[1].toLocaleLowerCase())).slice(0, 6) : [];
  const selected = Math.min(active, suggestions.length - 1);
  const [taggedMembers, setTaggedMembers] = useState([]);

  useLayoutEffect(() => {
    const field = input.current;
    field.style.height = 'auto';
    field.style.height = `${field.scrollHeight}px`;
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
    if (disabled || !trimmed) return;
    onSend(trimmed, context());
    onReplyUsed?.(replyTo?.id);
    setBody(''); setTaggedMembers([]); setCaret(0); setDismissed(false); setFileError('');
  }

  async function upload(file) {
    const sentReplyId = replyTo?.id;
    await onUpload(file, trimmed, context());
    // Preserve text or a different reply selected while the upload was running.
    setBody(draft => draft === body ? '' : draft);
    onReplyUsed?.(sentReplyId);
  }

  function chooseMember(member) {
    if (!match) return;
    const existing = selectedMentions(body, taggedMembers);
    if (existing.length >= 20 && !existing.some(row => row.userId === member.id)) {
      setFileError('Tag up to 20 room members per message.'); return;
    }
    const start = caret - match[1].length - 1;
    const inserted = `@${member.name} `;
    const next = body.slice(0, start) + inserted + body.slice(caret);
    if (next.length > 2000) { setFileError('Messages can be at most 2000 characters.'); return; }
    setBody(next); setCaret(start + inserted.length); setDismissed(true); setActive(0);
    setTaggedMembers(previous => [...previous.filter(row => row.id !== member.id), member]);
    requestAnimationFrame(() => { input.current?.focus(); input.current?.setSelectionRange(start + inserted.length, start + inserted.length); });
  }

  function keyDown(event) {
    if (event.nativeEvent.isComposing) return;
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
    <div className="rm-compose-shell">
      {replyTo && <div className="rm-reply-composer">
        <ReplyPreview reply={replyTo} />
        <button type="button" aria-label="Cancel reply" onClick={() => { onClearReply?.(); input.current?.focus(); }}>×</button>
      </div>}
      <div className="rm-compose-row">
        <FileUploadButton disabled={disabled} uploading={uploading} allowUploads={allowUploads} onChoose={setShareKind} onUpload={upload} onError={setFileError} />
        <div className="rm-input-wrap">
          {suggestions.length > 0 && <ul className="rm-mention-menu" id={listId} role="listbox" aria-label="Room members">
            {suggestions.map((member, index) => <li key={member.id} id={`${listId}-${member.id}`} role="option" aria-selected={index === selected}
              onMouseDown={event => event.preventDefault()} onClick={() => chooseMember(member)}>
              <MessageAvatar avatar={member.avatar} name={member.name} /><span>{member.name}</span>
            </li>)}
          </ul>}
          <textarea ref={input} aria-label="Message" rows="1" placeholder="Write a message…" value={body} role="combobox"
            aria-autocomplete="list" aria-expanded={suggestions.length > 0} aria-controls={suggestions.length ? listId : undefined}
            aria-activedescendant={suggestions.length ? `${listId}-${suggestions[selected].id}` : undefined}
            maxLength={2000} disabled={disabled} onChange={event => {
              setBody(event.target.value); setCaret(event.target.selectionStart); setActive(0); setDismissed(false);
            }} onSelect={event => setCaret(event.target.selectionStart)} onKeyDown={keyDown} />
        </div>
        <button type="button" className="rm-schedule-button" aria-label="Schedule a message" title="Schedule a message"
          onClick={() => setSchedule(true)}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
            strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5v5l3 2" /></svg>
        </button>
        <button type="submit" className="rm-send-button" disabled={disabled || !trimmed} aria-label="Send" title="Send">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
            strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m4 4 17 8-17 8 3-8-3-8Zm3 8h8" /></svg>
        </button>
      </div>
    </div>
    <small className="rm-composer-hint">Enter to send · Shift + Enter for a new line · @ to tag a member{allowUploads ? ' · Files up to 10 MB' : ' · Device uploads are disabled'}</small>
  </form>
    {shareKind && <ShareDialog room={room} group={group} initialKind={shareKind} draft={trimmed} context={context()} onClose={() => { setShareKind(null); input.current?.focus({ preventScroll: true }); }} onSent={message => { onShared?.(message); onReplyUsed?.(replyTo?.id); setBody(''); setTaggedMembers([]); setCaret(0); setFileError(''); }} />}
    {schedule && <ScheduledMessages root={scheduleRoot} draft={trimmed} context={context()} canSchedule={!disabled}
      onClose={() => setSchedule(false)} onScheduled={() => {
        setSchedule(false); onReplyUsed?.(replyTo?.id);
        setBody(''); setTaggedMembers([]); setCaret(0); setFileError(''); onScheduled();
      }} />}
  </>;
}
