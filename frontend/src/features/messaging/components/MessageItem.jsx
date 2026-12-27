import { useEffect, useMemo, useRef } from 'react';
import { isChatImage } from '../chatAttachments';
import ChatImage from './ChatImage';
import MessageAvatar from './MessageAvatar';
import MessageText from './MessageText';
import ReplyPreview from './ReplyPreview';
import { Link } from 'react-router';
import LibraryIcon, { ResourcePicture } from '../../library/LibraryIcon';
import { useAccount } from '../../account/AccountContext';
import { formatEventTime } from '../../events/eventTime';

const shareDestinations = {
  resource: 'library', folder: 'library', announcement: 'announcements', deadline: 'deadlines', video: 'Video Workbench',
};

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

export default function MessageItem({ message, userId, grouped, onShowSeen, onOpenMenu, onDownload, onReply, onJump, onShowReactions, selection, onSelect, selectionDisabled, idPrefix = 'message' }) {
  const account = useAccount();
  const mine = message.senderId === userId;
  const stamp = useMemo(() => <MessageStamp message={message} mine={mine} onShowSeen={selection ? null : onShowSeen} />,
    [message, mine, onShowSeen, selection]);
  const linked = message.kind === 'share' || message.source?.url;
  const { attachment } = message;
  const photo = isChatImage(attachment);
  const overlayStamp = photo && !message.body && !linked;
  const hold = useRef(null);
  const start = useRef(null);
  const suppressClick = useRef(false);
  useEffect(() => () => clearTimeout(hold.current), []);

  function cancelHold() { clearTimeout(hold.current); start.current = null; }
  function openMenu(event) {
    if (!event.currentTarget.contains(event.target)) return;
    event.preventDefault();
    if (selection) return;
    cancelHold();
    onOpenMenu?.(message, event.currentTarget, event.clientX, event.clientY);
  }
  function pointerDown(event) {
    cancelHold(); suppressClick.current = false;
    if (selection || !event.currentTarget.contains(event.target) || event.target.closest('a, button:not(.rm-photo-open)') || event.isPrimary === false || event.button > 0 || (event.pointerType !== 'touch' && event.pointerType !== 'pen')) return;
    const anchor = event.currentTarget;
    start.current = { x: event.clientX, y: event.clientY };
    hold.current = setTimeout(() => {
      suppressClick.current = true;
      onOpenMenu?.(message, anchor, event.clientX, event.clientY);
    }, 550);
  }

  return <li data-unseen-id={!mine && !message.seenByMe ? message.id : undefined}
    id={`${idPrefix}-${message.id}`} className={`rm-message${mine ? ' rm-message--mine' : ''}${grouped ? ' rm-message--grouped' : ''}${selection?.includes(message.id) ? ' rm-message--selected' : ''}`} tabIndex={0} aria-haspopup={selection ? undefined : 'menu'}
    onContextMenu={openMenu} onDoubleClick={event => {
      if (!selection && event.currentTarget.contains(event.target) && !event.target.closest('a, button')) onReply?.(message);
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
      disabled={selectionDisabled} onChange={() => onSelect(message)} aria-label={`Select message from ${message.senderName} at ${new Date(message.createdAt).toLocaleString()}`} />}
    {!mine && (grouped ? <span className="rm-avatar-space" aria-hidden="true" />
      : <MessageAvatar avatar={message.senderAvatar} name={message.senderName} />)}
    <div className="rm-message-content">
      {!selection && <button className="rm-message-actions" type="button" aria-label={`Message actions for ${mine ? 'your message' : message.senderName}`}
        aria-haspopup="menu" onClick={event => {
          const anchor = event.currentTarget;
          const bounds = anchor.getBoundingClientRect();
          onOpenMenu?.(message, anchor, bounds.right, bounds.bottom);
        }}>
        <LibraryIcon name="more" size={19} />
      </button>}
      <div className={photo ? 'rm-bubble rm-photo-bubble' : 'rm-bubble'}>
        {!mine && !grouped && <strong className="rm-sender" data-tone={message.senderId % 5}>{message.senderName}</strong>}
        {message.forwarded && <span className="rm-forwarded">
          <LibraryIcon name="share" size={14} />Forwarded</span>}
        {message.question && <span className="rm-question">{message.resolved ? 'Resolved question' : 'Open question'}</span>}
        <ReplyPreview reply={message.replyTo} onJump={onJump} />
        {photo ? <ChatImage key={attachment.id} message={message} userId={userId} onDownload={onDownload}
          stamp={overlayStamp ? stamp : null} /> : attachment && <button type="button" className="rm-attachment" onClick={() => onDownload(attachment)}>
          <ResourcePicture resource={{ fileName: attachment.name }} />
          <span><strong title={attachment.name}>{attachment.name}</strong><small>{formatBytes(attachment.size)} · Download</small></span>
          <LibraryIcon name="download" size={18} />
        </button>}
        <MessageText body={message.body} mentions={message.mentions} userId={userId} footer={linked || overlayStamp ? null : stamp} />
        {message.kind === 'share' ? message.source?.url ? <Link className="rm-share-card" to={message.source.url}>
          <span className="rm-share-icon"><LibraryIcon name={message.source.kind === 'resource' ? message.source.resourceKind || 'file' : message.source.kind} size={24} /></span>
          <span><small>{message.source.kind === 'video' ? `Video · Version ${message.source.version}` : message.source.kind === 'resource' ? 'Library resource' : message.source.kind}</small><strong>{message.source.title}</strong>
          {message.source.dueAt && <time dateTime={message.source.dueAt}>Due {formatEventTime(message.source.dueAt, account?.settings?.timezone)}</time>}<small>Open in {shareDestinations[message.source.kind] || 'room'}</small></span>
          <LibraryIcon name="chevron" size={16} /></Link> : <div className="rm-share-unavailable">This shared item is no longer available.</div>
          : message.source?.url && <Link className="rm-work-link" to={message.source.url}>Linked work · {message.source.title}</Link>}
        {linked && stamp}
      </div>
      {Boolean(message.reactions?.length) && <ReactionBadge reactions={message.reactions}
        disabled={Boolean(selection)} onClick={() => onShowReactions(message.id)} />}
    </div>
  </li>;
}

function MessageStamp({ message, mine, onShowSeen }) {
  const sent = new Date(message.createdAt);
  const time = <time dateTime={message.createdAt} title={sent.toLocaleString()}>{timeFormat.format(sent)}</time>;
  const status = message.seen ? 'Seen' : 'Sent';
  return <span className="rm-stamp">
    {message.editedAt && <span title={new Date(message.editedAt).toLocaleString()}>Edited</span>}
    {mine && onShowSeen ? <button type="button" className="rm-receipt" aria-haspopup="dialog"
      aria-label={`${status} · ${timeFormat.format(sent)} · Show who has seen this message`}
      title={`${status} · Seen by`} onClick={() => onShowSeen(message.id)}>
      {time}
      <svg className={message.seen ? 'rm-ticks--seen' : ''} width="18" height="14" viewBox="0 0 22 16"
        fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {message.seen ? <path d="m1.5 8 4 4.2 9-9.5M9.5 10.5l1.7 1.7 9-9.5" /> : <path d="m4.5 8 4 4.2 9-9.5" />}
      </svg>
    </button> : time}
  </span>;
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
