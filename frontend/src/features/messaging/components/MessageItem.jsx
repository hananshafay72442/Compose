import { useEffect, useRef } from 'react';
import MessageAvatar from './MessageAvatar';
import MessageText from './MessageText';
import ReplyPreview from './ReplyPreview';
import { Link } from 'react-router';
import LibraryIcon from '../../library/LibraryIcon';
import { useAccount } from '../../account/AccountContext';
import { formatEventTime } from '../../events/eventTime';

const shareDestinations = {
  resource: 'library', folder: 'library', announcement: 'announcements', deadline: 'deadlines', video: 'Video Workbench',
};

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

export default function MessageItem({ message, userId, currentUserName, currentUserAvatar, onOpenMenu, onDownload, onReply, onJump, onShowReactions, selection, onSelect, selectionDisabled, idPrefix = 'message' }) {
  const account = useAccount();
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
    if (selection) return;
    cancelHold();
    onOpenMenu?.(message, event.currentTarget, event.clientX, event.clientY);
  }
  function pointerDown(event) {
    cancelHold(); suppressClick.current = false;
    if (selection || event.target.closest('a, button') || event.isPrimary === false || event.button > 0 || (event.pointerType !== 'touch' && event.pointerType !== 'pen')) return;
    const anchor = event.currentTarget;
    start.current = { x: event.clientX, y: event.clientY };
    hold.current = setTimeout(() => {
      suppressClick.current = true;
      onOpenMenu?.(message, anchor, event.clientX, event.clientY);
    }, 550);
  }

  return <li id={`${idPrefix}-${message.id}`} className={`rm-message${mine ? ' rm-message--mine' : ''}${selection?.includes(message.id) ? ' rm-message--selected' : ''}`} tabIndex={0} aria-haspopup={selection ? undefined : 'menu'}
    onContextMenu={openMenu} onDoubleClick={event => {
      if (!selection && !event.target.closest('a, button')) onReply?.(message);
    }} onKeyDown={event => {
      if (selection) {
        if ((event.key === ' ' || event.key === 'Enter') && event.target === event.currentTarget) {
          event.preventDefault(); if (!selectionDisabled) onSelect(message);
        }
        return;
      }
      if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
        event.preventDefault(); const bounds = event.currentTarget.getBoundingClientRect();
        onOpenMenu?.(message, event.currentTarget, bounds.left + 20, bounds.top + 20);
      }
    }} onPointerDown={pointerDown} onPointerMove={event => {
      if (start.current && Math.hypot(event.clientX - start.current.x, event.clientY - start.current.y) > 10) clearTimeout(hold.current);
    }} onPointerUp={event => {
      if (start.current && !suppressClick.current && event.clientX - start.current.x > 54 &&
          Math.abs(event.clientY - start.current.y) < 28) onReply?.(message);
      cancelHold();
    }} onPointerCancel={cancelHold}
    onClickCapture={event => {
      if (selection && !event.target.closest('input')) {
        event.preventDefault();
        event.stopPropagation();
        if (!selectionDisabled) onSelect(message);
        return;
      }
      if (suppressClick.current) {
        event.preventDefault();
        event.stopPropagation();
        suppressClick.current = false;
      }
    }}>
    {selection && <input className="rm-select-message" type="checkbox" checked={selection.includes(message.id)}
      disabled={selectionDisabled} onChange={() => onSelect(message)} aria-label={`Select message from ${message.senderName} at ${sent.toLocaleString()}`} />}
    <MessageAvatar avatar={mine ? currentUserAvatar ?? message.senderAvatar : message.senderAvatar} name={message.senderName || (mine ? currentUserName : '')} />
    <div className="rm-message-content">
      <div className="rm-message-meta">
        <strong>{mine ? 'You' : message.senderName}</strong>
        <time dateTime={message.createdAt} title={sent.toLocaleString()}>{timeFormat.format(sent)}</time>
        {message.forwarded && <span className="rm-sent">Forwarded</span>}
        {message.editedAt && <span className="rm-sent" title={new Date(message.editedAt).toLocaleString()}>Edited</span>}
        {message.question && <span className="rm-sent">{message.resolved ? 'Resolved question' : 'Open question'}</span>}
        {!selection && <button className="rm-message-actions" type="button" aria-label={`Message actions for ${mine ? 'your message' : message.senderName}`}
          aria-haspopup="menu" onClick={event => {
            const anchor = event.currentTarget;
            const bounds = anchor.getBoundingClientRect();
            onOpenMenu?.(message, anchor, bounds.right, bounds.bottom);
          }}><span aria-hidden="true">⋯</span></button>}
      </div>
      <div className="rm-bubble">
        <ReplyPreview reply={message.replyTo} onJump={onJump} />
        {attachment && <button type="button" className="rm-attachment" onClick={() => onDownload(attachment)}>
          <span className="rm-file-type">{attachment.name.split('.').at(-1).toUpperCase()}</span>
          <span><strong>{attachment.name}</strong><small>{formatBytes(attachment.size)} · Download</small></span>
        </button>}
        <MessageText body={message.body} mentions={message.mentions} userId={userId} />
        {message.kind === 'share' ? message.source?.url ? <Link className="rm-share-card" to={message.source.url}>
          <span className="rm-share-icon"><LibraryIcon name={message.source.kind === 'resource' ? message.source.resourceKind || 'file' : message.source.kind} size={24} /></span>
          <span><small>{message.source.kind === 'video' ? `Video · Version ${message.source.version}` : message.source.kind === 'resource' ? 'Library resource' : message.source.kind}</small><strong>{message.source.title}</strong>
          {message.source.dueAt && <time dateTime={message.source.dueAt}>Due {formatEventTime(message.source.dueAt, account?.settings?.timezone)}</time>}<small>Open in {shareDestinations[message.source.kind] || 'room'}</small></span>
          <LibraryIcon name="chevron" size={16} /></Link> : <div className="rm-share-unavailable">This shared item is no longer available.</div>
          : message.source?.url && <Link className="rm-work-link" to={message.source.url}>Linked work · {message.source.title}</Link>}
      </div>
      {Boolean(message.reactions?.length) && <ReactionBadge reactions={message.reactions}
        disabled={Boolean(selection)} onClick={() => onShowReactions(message.id)} />}
    </div>
  </li>;
}

function formatBytes(size) {
  if (size >= 1024 * 1024) return `${(size / (1024 * 1024)).toFixed(1)} MB`;
  if (size >= 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${size} B`;
}

function ReactionBadge({ reactions, disabled, onClick }) {
  const total = reactions.reduce((sum, item) => sum + item.count, 0);
  const top = [...reactions].sort((a, b) => b.count - a.count).slice(0, 3);
  return <button type="button" className="rm-reaction" disabled={disabled} onClick={onClick}
    aria-haspopup="dialog" aria-label={`View ${total} ${total === 1 ? 'reaction' : 'reactions'} · ${reactions.map(r => r.emoji + ' ' + r.count).join(', ')}`}>
    {top.map(({ emoji }) => <span key={emoji}>{emoji}</span>)}
    {total > 1 && <strong>{total}</strong>}
  </button>;
}
