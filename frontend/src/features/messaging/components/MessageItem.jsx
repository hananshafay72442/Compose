import { useEffect, useRef } from 'react';
import MessageAvatar from './MessageAvatar';
import MessageText from './MessageText';
import ReplyPreview from './ReplyPreview';
import { Link } from 'react-router';

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

export default function MessageItem({ message, userId, currentUserName, onOpenMenu, onDownload, idPrefix = 'message' }) {
  const mine = message.senderId === userId;
  const sent = new Date(message.createdAt);
  const { attachment } = message;
  const hold = useRef(null);
  const start = useRef(null);
  const suppressClick = useRef(false);
  useEffect(() => () => clearTimeout(hold.current), []);

  function cancelHold() { clearTimeout(hold.current); start.current = null; }
  function openMenu(event) {
    event.preventDefault();
    cancelHold();
    onOpenMenu?.(message, event.currentTarget, event.clientX, event.clientY);
  }
  function pointerDown(event) {
    cancelHold(); suppressClick.current = false;
    if (event.target.closest('button') || event.isPrimary === false || event.button > 0 || (event.pointerType !== 'touch' && event.pointerType !== 'pen')) return;
    const anchor = event.currentTarget;
    start.current = { x: event.clientX, y: event.clientY };
    hold.current = setTimeout(() => {
      suppressClick.current = true;
      onOpenMenu?.(message, anchor, event.clientX, event.clientY);
    }, 550);
  }

  return <li id={`${idPrefix}-${message.id}`} className={`rm-message${mine ? ' rm-message--mine' : ''}`} tabIndex={0} aria-haspopup="menu"
    onContextMenu={openMenu} onKeyDown={event => {
      if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
        event.preventDefault(); const bounds = event.currentTarget.getBoundingClientRect();
        onOpenMenu?.(message, event.currentTarget, bounds.left + 20, bounds.top + 20);
      }
    }} onPointerDown={pointerDown} onPointerMove={event => {
      if (start.current && Math.hypot(event.clientX - start.current.x, event.clientY - start.current.y) > 10) cancelHold();
    }} onPointerUp={cancelHold} onPointerCancel={cancelHold}
    onClickCapture={event => { if (suppressClick.current) { event.preventDefault(); event.stopPropagation(); suppressClick.current = false; } }}>
    <MessageAvatar name={message.senderName || (mine ? currentUserName : '')} />
    <div className="rm-message-content">
      <div className="rm-message-meta">
        <strong>{mine ? 'You' : message.senderName}</strong>
        <time dateTime={message.createdAt} title={sent.toLocaleString()}>{timeFormat.format(sent)}</time>
        {mine && <span className="rm-sent">Sent</span>}
        {message.question && <span className="rm-sent">{message.resolved ? 'Resolved question' : 'Open question'}</span>}
        <button className="rm-message-actions" type="button" aria-label={`Message actions for ${mine ? 'your message' : message.senderName}`}
          aria-haspopup="menu" onClick={event => {
            const anchor = event.currentTarget;
            const bounds = anchor.getBoundingClientRect();
            onOpenMenu?.(message, anchor, bounds.right, bounds.bottom);
          }}><span aria-hidden="true">⋯</span></button>
      </div>
      <div className="rm-bubble">
        <ReplyPreview reply={message.replyTo} />
        {attachment && <button type="button" className="rm-attachment" onClick={() => onDownload(attachment)}>
          <span className="rm-file-type">{attachment.name.split('.').at(-1).toUpperCase()}</span>
          <span><strong>{attachment.name}</strong><small>{formatBytes(attachment.size)} · Download</small></span>
        </button>}
        <MessageText body={message.body} mentions={message.mentions} userId={userId} />
        {message.source?.url && <Link className="rm-work-link" to={message.source.url}>Linked work · {message.source.title}</Link>}
      </div>
    </div>
  </li>;
}

function formatBytes(size) {
  if (size >= 1024 * 1024) return `${(size / (1024 * 1024)).toFixed(1)} MB`;
  if (size >= 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${size} B`;
}
