import { Link, useSearchParams } from 'react-router';
import { MemberCount, RoomIcon, RoomMark } from '../rooms/RoomIdentity';
import { useCallback, useEffect, useId, useState } from 'react';
import { api } from '../../api';
import Modal from '../../components/Modal';
import WorkSourcePicker from '../rooms/WorkSourcePicker';
import MessageItem from './components/MessageItem';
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
  const [params, setParams] = useSearchParams();
  const focus = params.get('message');
  const [fetched, setFetched] = useState(null);
  const [discussionError, setDiscussionError] = useState('');
  const [linkEditor, setLinkEditor] = useState(null);
  const [source, setSource] = useState(null);
  const [linkBusy, setLinkBusy] = useState(false);
  const root = `/rooms/${room.id}/groups/${group.id}/messages`;
  const inTimeline = chat.messages.find(message => String(message.id) === focus);
  const hasFocusedMessage = Boolean(inTimeline);
  const focused = inTimeline || (String(fetched?.id) === focus ? fetched : null);
  useEffect(() => {
    if (!/^\d{1,10}$/.test(focus || '') || hasFocusedMessage) return;
    const controller = new AbortController();
    api(`${root}/${focus}`, { signal: controller.signal }).then(result => {
      if (!controller.signal.aborted) setFetched(result);
    }).catch(error => {
      if (!controller.signal.aborted) { setFetched(null); setDiscussionError(error.message); }
    });
    return () => controller.abort();
  }, [focus, root, hasFocusedMessage]);
  const closeMenu = useCallback(() => setMenu(null), []);
  const openMenu = useCallback((message, anchor, x, y) => setMenu({ message, anchor, x, y }), []);
  const showMenu = menu && (focused?.id === menu.message.id || chat.messages.some(message => message.id === menu.message.id));
  const admin = room.role === 'owner' || room.role === 'admin';
  const modes = [room.settings.messagingMode, group.messagingMode];
  const canSend = !room.archived && room.canMessage && !modes.includes('disabled') && (admin || !modes.includes('admins'));
  const restriction = room.archived ? 'This conversation is read-only.'
    : !room.canMessage ? 'Your messaging access has been restricted.'
    : modes.includes('disabled') ? 'Messaging is paused. You can still read earlier messages.'
    : 'Only room admins can send messages here.';

  function remove(id) {
    if (menu?.message.senderId === room.userId) {
      chat.deleteMessage(id);
      setFetched(current => current?.id === id ? null : current);
    }
    else setDecision({ id, report: false });
  }

  async function updateDiscussion(message, body) {
    setDiscussionError('');
    try {
      const item = await api(`${root}/${message.id}/discussion`, { method: 'PATCH', body });
      setFetched(current => current?.id === item.id ? item : current);
      chat.replaceMessage(item);
    } catch (err) {
      setDiscussionError(err.message);
      throw err;
    }
  }

  async function saveLink(event) {
    event.preventDefault();
    setLinkBusy(true);
    try {
      await updateDiscussion(linkEditor, { source: source ? { kind: source.kind, id: source.id } : null });
      setLinkEditor(null);
    } catch { /* The editor displays the error. */ }
    finally { setLinkBusy(false); }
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
      {discussionError && !linkEditor && <p className="rm-error" role="alert">{discussionError}</p>}
      {focused && <aside className="rm-focused" aria-label="Linked message">
        <button type="button" className="rm-text-button" onClick={() => setParams(current => {
          current.delete('message'); return current;
        }, { replace: true })}>Close linked message</button>
        <ol className="rm-message-list"><MessageItem message={focused} userId={room.userId} onOpenMenu={openMenu}
          onDownload={chat.downloadFile} idPrefix="linked-message" /></ol>
      </aside>}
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
        canManage={!room.archived && (admin || menu.message.senderId === room.userId)}
        onQuestion={message => updateDiscussion(message, message.question ? { resolved: !message.resolved } : { question: true }).catch(() => {})}
        onLink={message => { setDiscussionError(''); setSource(message.source); setLinkEditor(message); }}
        onReport={message => setDecision({ id: message.id, report: true })} onDelete={remove} />}
      {linkEditor && !room.archived && <Modal title="Link to room work" busy={linkBusy} onClose={() => setLinkEditor(null)}>
        <form className="rm-work-form" onSubmit={saveLink}>
          <WorkSourcePicker token={room.token} value={source} onChange={setSource} disabled={linkBusy} />
          {discussionError && <p role="alert">{discussionError}</p>}
          <button type="submit" disabled={linkBusy}>Save link</button>
        </form>
      </Modal>}
      {decision && <ReasonDialog title={label} confirm={label}
        detail={decision.report ? 'Room admins will review your report.' : 'This message will be hidden from the room.'}
        onClose={() => setDecision(null)} onSubmit={reason => decision.report
          ? chat.reportMessage(decision.id, reason) : chat.deleteMessage(decision.id, reason).then(() => {
            setFetched(current => current?.id === decision.id ? null : current);
          })} />}
    </section>
  );
}
