import { messagePlainText } from '../messageFormatting';

export default function ReplyPreview({ reply, onJump }) {
  if (!reply) return null;
  return <blockquote className="rm-quote" data-reply-to={reply.id}>
    {onJump && !reply.deleted ? <button type="button" onClick={() => onJump(reply.id)} aria-label="Jump to replied message">
      <strong>{reply.senderName || 'Room member'}</strong>
      <p>{messagePlainText(reply.body) || reply.attachmentName || 'Message'}</p>
    </button> : <><strong>{reply.senderName || 'Room member'}</strong>
    <p>{reply.deleted ? 'The original message was deleted.' : messagePlainText(reply.body) || reply.attachmentName || reply.attachment?.name || 'Message'}</p></>}
  </blockquote>;
}
