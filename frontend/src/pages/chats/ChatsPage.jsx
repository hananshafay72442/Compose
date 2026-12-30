import Skeleton, { SkeletonBar } from '../../components/Skeleton';
import { useEffect, useState, useEffectEvent, useRef } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useAccount } from '../../features/account/AccountContext';
import { listRooms } from '../../features/rooms/roomApi';
import { roomRequest } from '../../features/rooms/workspaceApi';
import { messagePlainText } from '../../features/messaging/messageFormatting';
import { timeZone } from '../../features/events/eventTime';
import { RoomIcon, RoomMark } from '../../features/rooms/RoomIdentity';
import { chatRows, recentChats, chatTimeLabel, selectDesktopChat } from './chatInbox';
import styles from './ChatsPage.module.css';
import directory from '../../layouts/dashboard/MobileDirectory.module.css';
import { RoomMessaging } from '../../features/messaging';
import Modal from '../../components/Modal';
import ProfileAvatar from '../../features/account/avatars/ProfileAvatar';

const chatFilters = [['all', 'All chats'], ['university', 'University'], ['groups', 'Groups']];

async function fetchWorkspace(token, signal) {
    const response = await roomRequest('/room/' + encodeURIComponent(token) + '/workspace', {signal});
    const workspace = await response.json();
    return { workspace, refreshedAt: Date.now() };
}

async function fetchChats(signal, includeWorkspace = false) {
    const rooms = await listRooms({signal});
    const rows = [];
    let next = 0, failures = 0;
    async function worker() {
        while (!signal.aborted && next < rooms.length) {
            const room = rooms[next++];
            try {
                const { workspace, refreshedAt } = await fetchWorkspace(room.token, signal);
                if (!signal.aborted) rows.push(...chatRows(room, workspace.groups || []).map(row=>includeWorkspace ? {...row,workspace,refreshedAt} : row));
            } catch {
                if (!signal.aborted) failures++;
            }
        }
    }
    await Promise.all(Array.from({length:Math.min(4,rooms.length)},worker));
    return {rows,failures};
}

function ChatPreview({ lastMessage, userId }) {
    const text = lastMessage?.text || '';
    return <small className={directory.preview}>{lastMessage
        ? `${lastMessage.senderId === userId ? 'You' : lastMessage.senderName}: ${text && (messagePlainText(text) || text)}`
        : 'No messages yet'}</small>;
}

function MobileChatList({ chats, userId, zone }) {
    const now = new Date();
    const dateFormat = new Intl.DateTimeFormat('en-GB', { timeZone: zone });
    return <ul className={directory.list} role="list" aria-label="Recent conversations">
        {chats.map(({ key, room, group, lastMessage, url }) => <li key={key}>
            <Link className={directory.row} to={url}>
                <RoomMark name={group.name} id={group.id} className={directory.avatar} />
                <span className={directory.details}>
                    <span className={directory.heading}>
                        <strong>{group.name}</strong>
                        {lastMessage && <time dateTime={lastMessage.createdAt}>{chatTimeLabel(lastMessage.createdAt, zone, now, dateFormat)}</time>}
                    </span>
                    <ChatPreview lastMessage={lastMessage} userId={userId} />
                    <small className={`${directory.meta} ${styles.chatRoom}`}>{room.roomName}</small>
                </span>
            </Link>
        </li>)}
    </ul>;
}

function ChatsLoading({ mobile }) {
    return <Skeleton label="Loading conversations">
        {mobile ? <div className={directory.filters}>
            {[69, 76, 83].map(width => <SkeletonBar key={width} width={width} height={35} shape="pill" />)}
        </div> : <h2>Recent conversations</h2>}
        <ul className={mobile ? directory.list : styles.rows}>
            {[70, 60, 57, 65].map(width => <li key={width}>
                <div className={mobile ? directory.row : styles.row}>
                    <SkeletonBar className={mobile ? directory.avatar : styles.avatar}
                        width={mobile ? 48 : 44} height={mobile ? 48 : 44} shape="round" />
                    <div className={styles.copy}><SkeletonBar width={width + '%'} height={15} />
                        <SkeletonBar width="42%" height={11} /><SkeletonBar width="77%" height={12} /></div>
                    {!mobile && <SkeletonBar width={37} height={10} />}
                </div>
            </li>)}
        </ul>
    </Skeleton>;
}

export default function ChatsPage({ mobile = false }) {
    const { user, settings } = useAccount();
    const [state,setState] = useState(null);
    const [query,setQuery] = useState('');
    const [filter, setFilter] = useState('all');
    const [error,setError] = useState('');
    const [attempt,setAttempt] = useState(0);
    useEffect(() => {
        const controller = new AbortController();
        fetchChats(controller.signal, !mobile).then(result => {if (!controller.signal.aborted) {setState(result);setError('');}})
            .catch(err => {if (!controller.signal.aborted) {setState(null);setError(err.message || 'Could not load conversations.');}});
        return () => controller.abort();
    }, [attempt,mobile]);
    const results = recentChats(state?.rows || [], query, filter);
    const empty = query.trim() ? 'No conversations match your search.'
        : mobile && filter !== 'all' ? 'No conversations in this filter.'
            : 'No conversations yet. Join or create a room to start chatting.';
    function retry() {setState(null);setError('');setAttempt(n=>n+1);}
    if (!mobile) return <DesktopChats state={state} setState={setState} results={results} error={error} retry={retry} query={query} setQuery={setQuery} filter={filter} setFilter={setFilter} empty={empty} user={user} zone={settings?.timezone || timeZone()} />;
    return <section className={styles.page} data-mobile={mobile || undefined}>
        <header><h1>Chats</h1>
            <button type="button" className={styles.refresh} onClick={retry} disabled={mobile && !state && !error}
                aria-label={mobile ? 'Refresh chats' : undefined} title={mobile ? 'Refresh chats' : undefined}>
                {mobile ? <RoomIcon name="refresh" size={20} /> : 'Refresh'}
            </button>
        </header>
        <label className={styles.search} data-search-field>
            {mobile && <RoomIcon name="search" size={18} />}
            <span className={styles.srOnly}>Search conversations</span>
            <input type="search" placeholder="Search conversations" value={query} onChange={event => setQuery(event.target.value)} />
        </label>
        {mobile && (Boolean(state?.rows.length) || filter !== 'all') && <div className={directory.filters}
            role="group" aria-label="Chat filters">
            {chatFilters.map(([value, label]) => <button key={value} type="button"
                aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>)}
        </div>}
        {error ? <p role="alert">{error} <button type="button" onClick={retry}>Retry</button></p> : !state ? <ChatsLoading mobile={mobile} /> : <>
            {state.failures > 0 && <p role="alert">Some rooms could not be loaded. <button type="button" onClick={retry}>Retry</button></p>}
            {Boolean(results.length) && <MobileChatList chats={results} userId={user?.id} zone={settings?.timezone || timeZone()} />}
            {!results.length && <p role={mobile ? 'status' : undefined}>{empty}</p>}
        </>}
    </section>;
}

/* Use the same authorized group timeline and composer as the room chat view. */
function DesktopChats({state,setState,results,error,retry,query,setQuery,filter,setFilter,empty,user,zone}) {
    const [params,setParams] = useSearchParams();
    const chosen = params.get('conversation');
    const selected = selectDesktopChat(state?.rows || [],results,chosen);
    const firstKey = results[0]?.key;
    useEffect(()=>{
        if (!chosen && firstKey) setParams(current=>{const next=new URLSearchParams(current);next.set('conversation',firstKey);next.delete('message');return next;},{replace:true});
    },[chosen,firstKey,setParams]);
    const token = selected?.room.token;
    const selectedKey = selected?.key;
    const refreshedAt = selected?.refreshedAt;
    const [infoKey,setInfoKey] = useState(null);
    const [refreshError,setRefreshError] = useState(null);
    const refreshRequest = useRef(null);
    const infoOpen = Boolean(selectedKey && infoKey===selectedKey);
    async function refreshRoom() {
        if (!token || refreshRequest.current?.token===token) return;
        refreshRequest.current?.controller.abort();
        const controller=new AbortController();
        const request={token,controller};
        refreshRequest.current=request;
        const {signal}=controller;
        try {
            const { workspace, refreshedAt } = await fetchWorkspace(token, signal);
            if (signal?.aborted) return;
            setState(current=>current ? {...current,rows:[...current.rows.filter(row=>row.room.token!==token),
                ...chatRows(workspace.room,workspace.groups || []).map(row=>({...row,workspace,refreshedAt}))]} : current);
            setRefreshError(null);
        } catch (err) {
            if(signal?.aborted) return;
            if(err.status===401 || err.status===403 || err.status===404) {
                setState(current=>current ? {...current,rows:current.rows.filter(row=>row.room.token!==token)} : current);
            }
            setRefreshError({token,message:err.message || 'Could not refresh the conversation.'});
        } finally {
            if(refreshRequest.current===request) refreshRequest.current=null;
        }
    }
    const refreshVisibleRoom = useEffectEvent(() => {
        if (!document.hidden) refreshRoom();
    });
    useEffect(()=>{
        if(!token) return;
        // The inbox already fetched each workspace. Switching conversations
        // should not start a second request for the same recent snapshot.
        let timer;
        function check() {
            refreshVisibleRoom();
            timer = setTimeout(check, 15000);
        }
        timer = setTimeout(check, Math.max(0, (refreshedAt || 0) + 15000 - Date.now()));
        return ()=>{if(refreshRequest.current?.token===token) {refreshRequest.current.controller.abort();refreshRequest.current=null;}clearTimeout(timer);};
    },[token,refreshedAt]);
    function choose(row) {
        setInfoKey(null);
        setParams(current=>{
            const next=new URLSearchParams(current);
            next.set('conversation',row.key);
            next.delete('message');
            return next;
        });
    }
    const workspace=selected?.workspace;
    const group=workspace?.groups?.find(item=>item.id===selected.group.id);
    return <section className={styles.desktopInbox} aria-label="Chats">
        <aside className={styles.inboxList} aria-label="Conversations">
            <div className={styles.inboxTools}>
                <label className={styles.search} data-search-field>
                    <span className={styles.srOnly}>Search conversations</span>
                    <input type="search" placeholder="Search conversations" value={query} onChange={event=>setQuery(event.target.value)} />
                </label>
                <button type="button" className={styles.inboxRefresh} aria-label="Refresh chats" title="Refresh chats" disabled={!state&&!error} onClick={retry}><RoomIcon name="refresh" size={19}/></button>
            </div>
            <div className={styles.inboxFilters} role="group" aria-label="Chat filters">
                {chatFilters.map(([id,label])=><button type="button" key={id} aria-pressed={filter===id} onClick={()=>setFilter(id)}>{label}</button>)}
            </div>
            <div className={styles.inboxScroll}>
                {error ? <p role="alert">{error} <button type="button" onClick={retry}>Retry</button></p> : !state ? <ChatsLoading mobile={false} /> : <>
                    {state.failures>0 && <p role="alert">Some rooms could not be loaded. <button type="button" onClick={retry}>Retry</button></p>}
                    <ul className={styles.desktopRows}>{results.map(row=><li key={row.key}><button type="button" className={styles.desktopRow} aria-pressed={selectedKey===row.key} onClick={()=>choose(row)}>
                        <RoomMark name={row.group.name} id={row.group.id} className={styles.avatar} />
                        <span className={styles.copy}><strong>{row.group.name}</strong><small>{row.room.roomName}</small><ChatPreview lastMessage={row.lastMessage} userId={user?.id}/></span>
                        {row.lastMessage && <time dateTime={row.lastMessage.createdAt}>{chatTimeLabel(row.lastMessage.createdAt,zone,new Date())}</time>}
                    </button></li>)}</ul>
                    {!results.length && <p role="status">{empty}</p>}
                </>}
            </div>
        </aside>
        <div className={styles.inboxConversation}>
            {refreshError && (refreshError.token===token || chosen?.startsWith(refreshError.token+':')) && <p className={styles.inboxError} role="alert">{refreshError.message}</p>}
            {workspace && group ? <>
                <div className={styles.roomContext}><span>{workspace.room.roomName}</span><Link to={selected.url}>Open in room</Link></div>
                <RoomMessaging room={workspace.room} group={group} members={workspace.members} groups={workspace.groups}
                    backTo="/dashboard/chats" onGroupInfo={()=>setInfoKey(selectedKey)} groupInfoOpen={infoOpen} onWorkspaceChange={()=>refreshRoom()}/>
            </> : <div className={styles.inboxEmpty}><RoomIcon name="chat" size={30}/><p>{chosen ? 'Select an available conversation.' : 'Choose a conversation to start chatting.'}</p></div>}
        </div>
        {infoOpen && workspace && group && <Modal id="room-info-panel" title={group.name} onClose={()=>setInfoKey(null)} focusField={false}>
            <p>{workspace.room.roomName}</p><ul className={styles.infoMembers}>{workspace.members.map(member=><li key={member.id}><ProfileAvatar name={member.name} avatar={member.avatar}/><span>{member.name}</span></li>)}</ul>
            <Link to={selected.url}>Open conversation in room</Link>
        </Modal>}
    </section>;
}
