import MessageInput from './components/MessageInput';
import MessageList from './components/MessageList';
import { useRoomMessages } from './hooks/useRoomMessages';
import { useAccount } from '../account/AccountContext';
import './messaging.css';

export default function RoomMessaging({ room, group, onWorkspaceChange }) {
  return <RoomChat key={`${room.id}:${group.id}:${room.userId}`} room={room} group={group} onWorkspaceChange={onWorkspaceChange} />;
}

function RoomChat({ room, group }) {
  const account = useAccount();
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
      </header>
      {chat.error && <p className="rm-error" role="alert">{chat.error}</p>}
      {chat.actionError && <p className="rm-error" role="alert">{chat.actionError}</p>}
      {chat.hasMore && <button type="button" className="rm-text-button rm-history" disabled={chat.loadingOlder}
        onClick={chat.loadOlder}>{chat.loadingOlder ? 'Loading…' : 'Load earlier messages'}</button>}
      <MessageList messages={chat.messages} pending={chat.pending} loading={chat.loading}
        error={chat.error} userId={room.userId} role={room.role} currentUserName={account?.user?.name}
        onRetry={chat.sendMessage}
        canRetry={canSend} onDelete={chat.deleteMessage} onDownload={chat.downloadFile} />
      {!canSend && <p className="rm-notice" role="status">{restriction}</p>}
      <MessageInput disabled={!canSend || Boolean(chat.error)} uploading={chat.uploading}
        allowUploads={room.settings.allowUploads} onSend={chat.sendMessage} onUpload={chat.uploadFile} />
    </section>
  );
}



