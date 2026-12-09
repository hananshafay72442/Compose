import Skeleton, { SkeletonBar } from '../../components/Skeleton';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useAccount } from '../../features/account/AccountContext';
import { listRooms } from '../../features/rooms/roomApi';
import { roomRequest } from '../../features/rooms/workspaceApi';
import RoomPicture from '../../features/rooms/avatars/RoomPicture';
import { timeZone } from '../../features/events/eventTime';
import { RoomIcon } from '../../features/rooms/RoomIdentity';
import { chatRows, filterChats, recentChats, chatTimeLabel } from './chatInbox';
import styles from './ChatsPage.module.css';
import directory from '../../layouts/dashboard/MobileDirectory.module.css';

const chatFilters = [['all', 'All chats'], ['university', 'University'], ['groups', 'Groups']];

async function fetchChats(signal) {
    const rooms = await listRooms({signal});
    const rows = [];
    let next = 0, failures = 0;
    async function worker() {
        while (!signal.aborted && next < rooms.length) {
            const room = rooms[next++];
            try {
                const response = await roomRequest('/room/' + encodeURIComponent(room.token) + '/workspace', {signal});
                const data = await response.json();
                if (!signal.aborted) rows.push(...chatRows(room, data.groups || []));
            } catch {
                if (!signal.aborted) failures++;
            }
        }
    }
    await Promise.all(Array.from({length:Math.min(4,rooms.length)},worker));
    return {rows,failures};
}

function ChatPreview({ lastMessage, userId }) {
    return <small>{lastMessage ? `${lastMessage.senderId === userId ? 'You' : lastMessage.senderName}: ${lastMessage.text}` : 'No messages yet'}</small>;
}

function ChatDate({ lastMessage }) {
    return lastMessage && <time dateTime={lastMessage.createdAt}>
        {new Date(lastMessage.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
    </time>;
}

function MobileChatList({ chats, userId, zone }) {
    const now = new Date();
    return <ul className={directory.list} role="list" aria-label="Recent conversations">
        {chats.map(({ key, room, group, lastMessage, url }) => <li key={key}>
            <Link className={`${directory.row} ${styles.mobileChat}`} to={url}>
                <RoomPicture avatar={room.avatar} preset={room.preset} className={`${directory.avatar} ${styles.chatAvatar}`} />
                <span className={styles.chatDetails}>
                    <span className={styles.chatHeading}>
                        <strong>{group.name}</strong>
                        {lastMessage && <time dateTime={lastMessage.createdAt}>{chatTimeLabel(lastMessage.createdAt, zone, now)}</time>}
                    </span>
                    <small className={styles.chatRoom}>{room.roomName}</small>
                    <ChatPreview lastMessage={lastMessage} userId={userId} />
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
                <div className={mobile ? `${directory.row} ${styles.mobileChat}` : styles.row}>
                    <SkeletonBar className={mobile ? `${directory.avatar} ${styles.chatAvatar}` : styles.avatar}
                        width={44} height={44} shape={mobile ? 'round' : 'control'} />
                    <div className={styles.copy}><SkeletonBar width={width + '%'} height={15} />
                        <SkeletonBar width="42%" height={11} /><SkeletonBar width="77%" height={12} /></div>
                    <SkeletonBar width={37} height={10} />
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
        fetchChats(controller.signal).then(result => {if (!controller.signal.aborted) {setState(result);setError('');}})
            .catch(err => {if (!controller.signal.aborted) {setState(null);setError(err.message || 'Could not load conversations.');}});
        return () => controller.abort();
    }, [attempt]);
    const results = mobile ? recentChats(state?.rows || [], query, filter) : filterChats(state?.rows || [], query);
    const empty = query.trim() ? 'No conversations match your search.'
        : mobile && filter !== 'all' ? 'No conversations in this filter.'
            : 'No conversations yet. Join or create a room to start chatting.';
    function retry() {setState(null);setError('');setAttempt(n=>n+1);}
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
            {mobile ? Boolean(results.length) && <MobileChatList chats={results} userId={user?.id} zone={settings?.timezone || timeZone()} /> : <>
                <h2>Recent conversations</h2>
                <div className={styles.rows}>{results.map(({ key, room, group, lastMessage, url }) => <Link className={styles.row} to={url} key={key}>
                    <RoomPicture avatar={room.avatar} preset={room.preset} className={styles.avatar} />
                    <span className={styles.copy}><strong>{room.roomName}</strong>{!group.isGeneral && <small>{group.name}</small>}
                        <ChatPreview lastMessage={lastMessage} userId={user?.id} />
                    </span>
                    <ChatDate lastMessage={lastMessage} />
                </Link>)}</div>
            </>}
            {!results.length && <p role={mobile ? 'status' : undefined}>{empty}</p>}
        </>}
    </section>;
}
