import { Link, useSearchParams } from 'react-router';
import { MemberCount, RoomIcon, RoomMark } from '../rooms/RoomIdentity';
import { useCallback, useEffect, useId, useState } from 'react';
import { api } from '../../api';
import Modal from '../../components/Modal';
import WorkSourcePicker from '../rooms/WorkSourcePicker';
import SelectedMessagesDialog from './components/SelectedMessagesDialog';
import MessageInput from './components/MessageInput';
import ReactionDetails from './components/ReactionDetails';
import MessageList from './components/MessageList';
import MessageContextMenu from './components/MessageContextMenu';
import PinnedMessages from './components/PinnedMessages';
import { EditMessageDialog, ForwardMessageDialog, SearchMessagesDialog } from './components/ChatDialogs';
import { useRoomMessages } from './hooks/useRoomMessages';
import SeenByDialog from './components/SeenByDialog';
import ReasonDialog from '../rooms/ReasonDialog';
import './messaging.css';

export default function RoomMessaging({ room, group, members = [], groups = [], onWorkspaceChange, onGroupInfo, groupInfoOpen = false, backTo, backLabel = 'Back to conversations' }) {
  return <RoomChat key={`${room.id}:${group.id}:${room.userId}`} room={room} group={group} members={members} groups={groups} onWorkspaceChange={onWorkspaceChange} onGroupInfo={onGroupInfo} groupInfoOpen={groupInfoOpen} backTo={backTo} backLabel={backLabel} />;
}

function RoomChat({ room, group, members, groups, onWorkspaceChange, onGroupInfo, groupInfoOpen, backTo, backLabel }) {
  const memberCountId = useId();
  const [seenId, setSeenId] = useState(null);
  const chat = useRoomMessages(room.id, group.id, room.userId, onWorkspaceChange, group.lastMessage?.id);
  const seenMessage = seenId && chat.messages.find(message => message.id === seenId && message.senderId === room.userId);
  const [replyTo, setReplyTo] = useState(null);
  const [reactionId, setReactionId] = useState(null);
  const reactionMessage = reactionId && chat.messages.find(item => item.id === reactionId);
  const [menu, setMenu] = useState(null);
  const [decision, setDecision] = useState(null);
  const [search, setSearch] = useState(false);
  const [editing, setEditing] = useState(null);
  const [forwarding, setForwarding] = useState(null);
  const [notice, setNotice] = useState('');
  const [selection, setSelection] = useState(null);
  const [batch, setBatch] = useState(null);
  const [jumpRequest, setJumpRequest] = useState(0);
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
  const selectedMessages = chat.messages.filter(message => selection?.includes(message.id));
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
  const openMenu = useCallback((message, anchor, x, y) => setMenu({ message, anchor, x, y, openedAt: Date.now() }), []);
  const showMenu = menu && !selection && chat.messages.some(message => message.id === menu.message.id);
  const admin = room.role === 'owner' || room.role === 'admin';
  const modes = group.isGeneral ? [] : [room.settings.messagingMode, group.messagingMode];
  const canMessage = group.isGeneral || room.canMessage;
  const paused = modes.includes('disabled');
  const adminOnly = !admin && modes.includes('admins');
  const canSend = group.canSend ?? (!room.archived && !room.suspended && canMessage && !paused && !adminOnly);
  const restriction = room.suspended ? 'Your room participation is temporarily suspended.'
    : room.archived ? 'This conversation is read-only.'
    : paused ? 'Messaging is paused.'
    : adminOnly ? <>Only <strong>admins</strong> can send messages here.</>
    : 'You don’t have permission to send messages here.';

  const canInteract = canSend && !chat.error;
  const canEdit = canInteract && menu?.message.kind === 'text' && menu.message.senderId === room.userId
    && menu.openedAt - Date.parse(menu.message.createdAt) < 15 * 60000;
  const reply = canInteract ? setReplyTo : undefined;

  const { hasMore, loadingOlder, loading, loadOlder, actionError } = chat;
  useEffect(() => {
    if (String(fetched?.id) === focus && !hasFocusedMessage && hasMore && !loadingOlder && !loading && !actionError) loadOlder();
  }, [focus, fetched, hasFocusedMessage, hasMore, loadingOlder, loading, loadOlder, actionError]);

  useEffect(() => {
    if (!selection || batch) return;
    const cancel = event => { if (event.key === 'Escape') setSelection(null); };
    document.addEventListener('keydown', cancel);
    return () => document.removeEventListener('keydown', cancel);
  }, [selection, batch]);

  function toggleSelected(message) {
    setSelection(current => current?.includes(message.id) ? current.filter(id => id !== message.id) : [...(current || []), message.id]);
  }

  function focusMessage(id) {
    chat.clearActionError();
    setJumpRequest(current => current + 1);
    setSearch(false);
    setDiscussionError('');
    setParams(current => {
      current.set('message', String(id));
      return current;
    }, { replace: true });
  }

  function updateInChat(item) {
    setFetched(current => current?.id === item.id ? item : current);
    chat.replaceMessage(item);
  }

  async function react(message, emoji) {
    setDiscussionError('');
    try {
      const remove = message.reactions?.some(item => item.mine && item.emoji === emoji);
      updateInChat(await api(`${root}/${message.id}/reaction`, { method: 'PUT', body: { emoji: remove ? null : emoji } }));
    } catch (error) { setDiscussionError(error.message); }
  }

  async function copy(text) {
    try { await navigator.clipboard.writeText(text); setNotice(selection ? 'Selected messages copied.' : 'Message copied.'); }
    catch { setDiscussionError('Could not copy the message.'); }
  }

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
        <Link to={backTo} className="rm-back" aria-label={backLabel} preventScrollReset><RoomIcon name="back" /></Link>
        <h2 className="rm-chat-heading"><button type="button" className="rm-group-info" onClick={onGroupInfo}
          aria-haspopup="dialog" aria-controls="room-info-panel" aria-expanded={groupInfoOpen} aria-label={`Group info for ${group.name}`} aria-describedby={memberCountId}>
          <RoomMark name={group.name} id={group.id} />
          <span><strong>{group.name}</strong><small id={memberCountId}><MemberCount count={members.length} /></small></span>
        </button></h2>
        <button type="button" className="rm-search-button" aria-label="Search this group" title="Search this group"
          onClick={() => setSearch(true)}><RoomIcon name="search" size={19} /></button>
      </header>
      {chat.pins.length > 0 && <PinnedMessages key={chat.pins.map(pin => pin.id).join('-')}
        pins={chat.pins} onJump={focusMessage} />}
      {chat.error && <p className="rm-error" role="alert">{chat.error}</p>}
      {chat.actionError && <p className="rm-error" role="alert">{chat.actionError}</p>}
      {notice && <p className="rm-notice" role="status">{notice} <button type="button" onClick={() => setNotice('')} aria-label="Dismiss message notice">×</button></p>}
      {chat.actionNotice && <p className="rm-notice" role="status">{chat.actionNotice}</p>}
      {discussionError && !linkEditor && <p className="rm-error" role="alert">{discussionError}</p>}
      {selection && <div className="rm-selection-bar" role="toolbar" aria-label="Selected message actions">
        <button type="button" aria-label="Cancel message selection" disabled={Boolean(batch)} onClick={() => setSelection(null)}>×</button>
        <strong aria-live="polite">{selectedMessages.length} selected</strong>
        <button type="button" disabled={!selectedMessages.length || Boolean(batch)} onClick={() => copy(selectedMessages.map(message =>
          `${message.senderName} · ${new Date(message.createdAt).toLocaleString()}\n${message.body || message.attachment?.name || message.source?.title || ''}`).join('\n\n'))}>Copy</button>
        <button type="button" disabled={!canInteract || !selectedMessages.length || groups.length < 2 || selectedMessages.some(message => !['text', 'share'].includes(message.kind)) || Boolean(batch)}
          title={selectedMessages.some(message => !['text', 'share'].includes(message.kind)) ? 'Choose text messages or shared items to forward' : undefined}
          onClick={() => setBatch({ action: 'forward', messages: selectedMessages })}>Forward</button>
        <button type="button" className="rm-menu-delete" disabled={room.archived || !selectedMessages.length || selectedMessages.some(message => !admin && message.senderId !== room.userId) || Boolean(batch)}
          title={!admin && selectedMessages.some(message => message.senderId !== room.userId) ? 'You can delete your own messages' : undefined}
          onClick={() => setBatch({ action: 'delete', messages: selectedMessages })}>Delete</button>
      </div>}
      <div className="rm-wallpaper">
        <MessageList messages={chat.messages} pending={chat.pending} loading={chat.loading}
          error={chat.error} userId={room.userId} onSeen={chat.markSeen} onShowSeen={setSeenId}
          selection={selection} onSelect={toggleSelected} selectionDisabled={Boolean(batch)} jumpToId={focus} jumpRequest={jumpRequest}
          onRetry={chat.sendMessage} hasMore={chat.hasMore} loadingOlder={chat.loadingOlder} onLoadOlder={chat.loadOlder}
          canSend={canSend} onOpenMenu={openMenu} onDownload={chat.downloadFile}
          onReply={reply} onJump={focusMessage} onShowReactions={setReactionId} />
      </div>
      {canSend ? <>
        {room.effectivePermissions?.upload_files === false && <p className="rm-notice"><Link to="?view=settings&section=permissions">Request file upload access</Link></p>}
        {!selection && <MessageInput room={room} group={group} onShared={message => { chat.receiveMessage(message); onWorkspaceChange?.(); }} disabled={Boolean(chat.error)} uploading={chat.uploading}
          allowUploads={room.effectivePermissions?.upload_files ?? room.settings.allowUploads} members={members} replyTo={replyTo}
          onClearReply={() => setReplyTo(null)} onReplyUsed={id => setReplyTo(current => current?.id === id ? null : current)}
          onSend={(body, context) => chat.sendMessage(body, undefined, context)} onUpload={chat.uploadFile}
          scheduleRoot={`/rooms/${room.id}/groups/${group.id}/scheduled-messages`} onScheduled={() => setNotice('Message scheduled. Open the clock to manage it.')} />}
      </> : <p className="rm-read-only" role="status">{restriction}</p>}
      {seenMessage && <SeenByDialog message={seenMessage} onClose={() => setSeenId(null)} />}
      {reactionMessage && <ReactionDetails message={reactionMessage} userId={room.userId}
        onReact={canInteract ? react : undefined} onClose={() => setReactionId(null)} />}
      {showMenu && <MessageContextMenu menu={menu} canDelete={!room.archived && (admin || menu.message.senderId === room.userId)}
        onShowSeen={menu.message.senderId === room.userId ? setSeenId : undefined}
        canReport={!room.archived && menu.message.senderId !== room.userId}
        canReply={canInteract} onClose={closeMenu} onReply={reply}
        onPin={canInteract ? chat.pinMessage : undefined} pinning={chat.pinning}
        pinned={chat.pins.some(pin => pin.id === menu.message.id)}
        onSelect={message => { setSelection([message.id]); setReplyTo(null); }}
        onEdit={canEdit ? setEditing : undefined} onReact={canInteract ? react : undefined}
        onCopy={copy} onForward={canInteract && groups.length > 1 ? setForwarding : undefined}
        canManage={!room.archived && (admin || menu.message.senderId === room.userId)}
        onQuestion={message => updateDiscussion(message, message.question ? { resolved: !message.resolved } : { question: true }).catch(() => {})}
        onLink={message => { setDiscussionError(''); setSource(message.source); setLinkEditor(message); }}
        onReport={message => setDecision({ id: message.id, report: true })} onDelete={remove} />}
      {batch && <SelectedMessagesDialog {...batch} groups={groups.filter(item => item.id !== group.id)} userId={room.userId}
        onClose={complete => { setBatch(null); if (complete === true) setSelection(null); }}
        onComplete={id => setSelection(current => current?.filter(value => value !== id) || null)}
        onProcess={async (message, groupId, clientId, reason) => {
          if (batch.action === 'forward') {
            await api(`${root}/${message.id}/forward`, { method: 'POST', body: { groupId, clientId } });
          } else {
            await chat.deleteMessage(message.id, reason || 'Removed by the author.');
          }
          onWorkspaceChange?.();
        }} />}
      {search && <SearchMessagesDialog root={root} onSelect={focusMessage} onClose={() => setSearch(false)} />}
      {editing && <EditMessageDialog message={editing} onClose={() => setEditing(null)} onSave={async body => {
        updateInChat(await api(`${root}/${editing.id}`, { method: 'PATCH', body: { body } }));
        onWorkspaceChange?.();
      }} />}
      {forwarding && <ForwardMessageDialog message={forwarding} groups={groups.filter(item => item.id !== group.id)}
        onClose={() => setForwarding(null)} onSend={async (groupId, clientId) => {
          await api(`${root}/${forwarding.id}/forward`, { method: 'POST', body: { groupId, clientId } });
          onWorkspaceChange?.();
          setNotice('Message forwarded.');
        }} />}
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
