import { messagePlainText } from '../messageFormatting';

export default function ReplyPreview({ reply, onJump }) {
  if (!reply) return null;
  const text = reply.deleted ? 'The original message was deleted.'
    : reply.sourceTitle || messagePlainText(reply.body) || reply.attachmentName || reply.attachment?.name
      || reply.source?.title || 'Message';
  const preview = <><strong>{reply.senderName || 'Room member'}</strong><p>{text}</p></>;
  return <blockquote className="rm-quote" data-reply-to={reply.id} data-tone={reply.senderId % 5}>
    {onJump && !reply.deleted ? <button type="button" onClick={() => onJump(reply.id)} aria-label="Jump to replied message">
      {preview}
    </button> : preview}
  </blockquote>;
}
