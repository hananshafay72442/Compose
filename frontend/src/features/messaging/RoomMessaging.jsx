import { Link } from 'react-router';
import { MemberCount, RoomIcon, RoomMark } from '../rooms/RoomIdentity';
import { useCallback, useId, useState } from 'react';
import MessageInput from './components/MessageInput';
import MessageList from './components/MessageList';
import MessageContextMenu from './components/MessageContextMenu';
import { useRoomMessages } from './hooks/useRoomMessages';
import { useAccount } from '../account/AccountContext';
import ReasonDialog from '../rooms/ReasonDialog';
import './messaging.css';

export default function RoomMessaging({ room, group, members = [], onWorkspaceChange, onGroupInfo, backTo }) {
  return <RoomChat key={`${room.id}:${group.id}:${room.userId}`} room={room} group={group} members={members} onWorkspaceChange={onWorkspaceChange} onGroupInfo={onGroupInfo} backTo={backTo} />;
}

function RoomChat({ room, group, members, onWorkspaceChange, onGroupInfo, backTo }) {
  const memberCountId = useId();
  const account = useAccount();
  const chat = useRoomMessages(room.id, group.id, room.userId, onWorkspaceChange);
  const [replyTo, setReplyTo] = useState(null);
  const [menu, setMenu] = useState(null);
  const [decision, setDecision] = useState(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const openMenu = useCallback((message, anchor, x, y) => setMenu({ message, anchor, x, y }), []);
  const showMenu = menu && chat.messages.some(message => message.id === menu.message.id);
  const admin = room.role === 'owner' || room.role === 'admin';
  const modes = [room.settings.messagingMode, group.messagingMode];
  const canSend = !room.archived && room.canMessage && !modes.includes('disabled') && (admin || !modes.includes('admins'));
  const restriction = room.archived ? 'This conversation is read-only.'
    : !room.canMessage ? 'Your messaging access has been restricted.'
    : modes.includes('disabled') ? 'Messaging is paused. You can still read earlier messages.'
    : 'Only room admins can send messages here.';

  function remove(id) {
    if (chat.messages.find(message => message.id === id)?.senderId === room.userId) chat.deleteMessage(id);
    else setDecision({ id, report: false });
  }

  const label = decision?.report ? 'Report message' : 'Remove message';
  return (
    <section className="room-messaging" aria-label={`${group.name} messages`}>
      <header className="rm-header">
        <Link to={backTo} className="rm-back" aria-label="Back to conversations" preventScrollReset><RoomIcon name="back" /></Link>
        <h2 className="rm-chat-heading"><button type="button" className="rm-group-info" onClick={onGroupInfo}
          aria-haspopup="dialog" aria-label={`Group info for ${group.name}`} aria-describedby={memberCountId}>
          <RoomMark name={group.name} id={group.id} />
          <span><strong>{group.name}</strong><small id={memberCountId}><MemberCount count={members.length} /></small></span>
        </button></h2>
        <span className={`rm-status${chat.status === 'live' && !chat.error ? ' rm-status--connected' : ''}`} role="status">{chat.error ? 'Updates interrupted' : chat.status === 'live' ? 'Live'
          : chat.status === 'connecting' ? 'Connecting…' : 'Checking for messages'}</span>
      </header>
      {chat.error && <p className="rm-error" role="alert">{chat.error}</p>}
      {chat.actionError && <p className="rm-error" role="alert">{chat.actionError}</p>}
      {chat.actionNotice && <p className="rm-notice" role="status">{chat.actionNotice}</p>}
      {chat.hasMore && <button type="button" className="rm-text-button rm-history" disabled={chat.loadingOlder}
        onClick={chat.loadOlder}>{chat.loadingOlder ? 'Loading…' : 'Load earlier messages'}</button>}
      <MessageList messages={chat.messages} pending={chat.pending} loading={chat.loading}
        error={chat.error} userId={room.userId} currentUserName={account?.user?.name}
        onRetry={chat.sendMessage}
        canRetry={canSend} onOpenMenu={openMenu} onDownload={chat.downloadFile} />
      {!canSend && <p className="rm-notice" role="status">{restriction}</p>}
      <MessageInput disabled={!canSend || Boolean(chat.error)} uploading={chat.uploading}
        allowUploads={room.settings.allowUploads} members={members} replyTo={replyTo}
        onClearReply={() => setReplyTo(null)} onReplyUsed={id => setReplyTo(current => current?.id === id ? null : current)}
        onSend={(body, context) => chat.sendMessage(body, undefined, context)} onUpload={chat.uploadFile} />
      {showMenu && <MessageContextMenu menu={menu} canDelete={!room.archived && (admin || menu.message.senderId === room.userId)}
        canReport={!room.archived && menu.message.senderId !== room.userId}
        canReply={canSend && !chat.error} onClose={closeMenu} onReply={message => setReplyTo({ ...message })}
        onReport={message => setDecision({ id: message.id, report: true })} onDelete={remove} />}
      {decision && <ReasonDialog title={label} confirm={label}
        detail={decision.report ? 'Room admins will review your report.' : 'This message will be hidden from the room.'}
        onClose={() => setDecision(null)} onSubmit={reason => decision.report
          ? chat.reportMessage(decision.id, reason) : chat.deleteMessage(decision.id, reason)} />}
    </section>
  );
}
