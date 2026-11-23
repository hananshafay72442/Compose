import MessageInput from './components/MessageInput';
import MessageList from './components/MessageList';
import { useRoomMessages } from './hooks/useRoomMessages';
import './messaging.css';

export default function RoomMessaging({ room, group, onWorkspaceChange, expanded = false, onToggleExpanded }) {
  return <RoomChat key={`${room.id}:${group.id}:${room.userId}`} room={room} group={group} onWorkspaceChange={onWorkspaceChange} expanded={expanded} onToggleExpanded={onToggleExpanded} />;
}

function RoomChat({ room, group, expanded, onToggleExpanded }) {
  const chat = useRoomMessages(room.id, group.id, room.userId);
  const admin = room.role === 'owner' || room.role === 'admin';
  const modes = [room.settings.messagingMode, group.messagingMode];
  const canSend = room.canMessage && !modes.includes('disabled') && (admin || !modes.includes('admins'));
  const restriction = !room.canMessage ? 'Your messaging access has been restricted.'
    : modes.includes('disabled') ? 'Messaging is paused. You can still read earlier messages.'
    : 'Only room admins can send messages here.';

  return (
    <section className="room-messaging" aria-label={`${group.name} messages`}>
      <header className="rm-header">
        <span className="rm-room-icon" aria-hidden="true">#</span>
        <div><h2>{group.name}</h2><p>Messages and shared files</p></div>
        <span className="rm-status" role="status">{chat.error ? 'Updates interrupted' : chat.status === 'live' ? 'Live' : chat.status === 'connecting' ? 'Connecting…' : 'Reconnecting…'}</span>
        {onToggleExpanded && <button type="button" className="rm-expand-button" onClick={onToggleExpanded}
          aria-pressed={expanded} title={expanded ? 'Restore room layout (Esc)' : 'Give chat the whole room area'}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {expanded ? <path d="M4 9h5V4m11 5h-5V4M4 15h5v5m11-5h-5v5" /> : <path d="M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5" />}
          </svg>
          {expanded ? 'Back to room' : 'Expand chat'}
        </button>}
      </header>
      {chat.error && <p className="rm-error" role="alert">{chat.error}</p>}
      {chat.actionError && <p className="rm-error" role="alert">{chat.actionError}</p>}
      {chat.hasMore && <button type="button" className="rm-text-button rm-history" disabled={chat.loadingOlder}
        onClick={chat.loadOlder}>{chat.loadingOlder ? 'Loading…' : 'Load earlier messages'}</button>}
      <MessageList messages={chat.messages} pending={chat.pending} loading={chat.loading}
        error={chat.error} userId={room.userId} role={room.role} onRetry={chat.sendMessage}
        canRetry={canSend} onDelete={chat.deleteMessage} onDownload={chat.downloadFile} />
      {!canSend && <p className="rm-notice" role="status">{restriction}</p>}
      <MessageInput disabled={!canSend || Boolean(chat.error)} uploading={chat.uploading}
        allowUploads={room.settings.allowUploads} onSend={chat.sendMessage} onUpload={chat.uploadFile} />
    </section>
  );
}

