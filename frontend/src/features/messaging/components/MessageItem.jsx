import MessageAvatar from './MessageAvatar';

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });

export default function MessageItem({ message, userId, role, currentUserName, onDelete, onDownload }) {
  const mine = message.senderId === userId;
  const canDelete = mine || role === "owner" || role === "admin";
  const sent = new Date(message.createdAt);
  const { attachment } = message;

  return (
    <li className={`rm-message${mine ? " rm-message--mine" : ""}`}>
      <MessageAvatar name={message.senderName || (mine ? currentUserName : '')} />
      <div className="rm-message-content">
        <div className="rm-message-meta">
          <strong>{mine ? "You" : message.senderName}</strong>
          <time dateTime={message.createdAt} title={sent.toLocaleString()}>{timeFormat.format(sent)}</time>
          {mine && <span className="rm-sent">Sent</span>}
          {canDelete && (
            <button
              type="button"
              className="rm-text-button rm-delete"
              aria-label={`Delete message ${message.id}`}
              onClick={() => onDelete(message.id)}
            >Delete</button>
          )}
        </div>
        <div className="rm-bubble">
          {attachment && (
            <button type="button" className="rm-attachment" onClick={() => onDownload(attachment)}>
              <span className="rm-file-type">{attachment.name.split(".").at(-1).toUpperCase()}</span>
              <span>
                <strong>{attachment.name}</strong>
                <small>{formatBytes(attachment.size)} · Download</small>
              </span>
            </button>
          )}
          {message.body && <p>{message.body}</p>}
        </div>
      </div>
    </li>
  );
}

function formatBytes(size) {
  if (size >= 1024 * 1024) return `${(size / (1024 * 1024)).toFixed(1)} MB`;
  if (size >= 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${size} B`;
}

