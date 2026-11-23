export default function ReplyPreview({ reply }) {
  if (!reply) return null;
  return <blockquote className="rm-quote" data-reply-to={reply.id}>
    <strong>{reply.senderName || 'Room member'}</strong>
    <p>{reply.deleted ? 'The original message was deleted.' : reply.body || reply.attachmentName || reply.attachment?.name || 'Message'}</p>
  </blockquote>;
}
