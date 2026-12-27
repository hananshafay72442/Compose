import { isChatImage } from '../chatAttachments';
import { messagePlainText } from '../messageFormatting';

export default function ReplyPreview({ reply, onJump }) {
  if (!reply) return null;
  const fileName = reply.attachmentName || reply.attachment?.name;
  const photo = !reply.deleted && isChatImage({ name: fileName });
  const text = reply.deleted ? 'The original message was deleted.'
    : reply.sourceTitle || messagePlainText(reply.body) || (photo ? 'Photo' : fileName)
      || reply.source?.title || 'Message';
  const preview = <><strong>{reply.senderName || 'Room member'}</strong><p>
    {photo && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <rect x="3" y="4" width="18" height="16" rx="3" /><circle cx="9" cy="9" r="1.5" /><path d="m4 17 5-4 3 2 4-4 5 5" />
    </svg>}{text}
  </p></>;
  return <blockquote className="rm-quote" data-reply-to={reply.id} data-tone={reply.senderId % 5}>
    {onJump && !reply.deleted ? <button type="button" onClick={() => onJump(reply.id)} aria-label="Jump to replied message">
      {preview}
    </button> : preview}
  </blockquote>;
}
