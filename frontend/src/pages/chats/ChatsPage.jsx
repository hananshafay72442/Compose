import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useAccount } from '../../features/account/AccountContext';
import { listRooms } from '../../features/rooms/roomApi';
import { roomRequest } from '../../features/rooms/workspaceApi';
import RoomPicture from '../../features/rooms/avatars/RoomPicture';
import { chatRows, filterChats } from './chatInbox';
import styles from './ChatsPage.module.css';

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

export default function ChatsPage() {
    const {user} = useAccount();
    const [state,setState] = useState(null);
    const [query,setQuery] = useState('');
    const [error,setError] = useState('');
    const [attempt,setAttempt] = useState(0);
    useEffect(() => {
        const controller = new AbortController();
        fetchChats(controller.signal).then(result => {if (!controller.signal.aborted) {setState(result);setError('');}})
            .catch(err => {if (!controller.signal.aborted) {setState(null);setError(err.message || 'Could not load conversations.');}});
        return () => controller.abort();
    }, [attempt]);
    const rows = filterChats(state?.rows || [], query);
    function retry() {setState(null);setError('');setAttempt(n=>n+1);}
    return <section className={styles.page}>
        <header><h1>Chats</h1><button type="button" onClick={retry}>Refresh</button></header>
        <label className={styles.search} data-search-field><span className={styles.srOnly}>Search conversations</span><input type="search" placeholder="Search conversations" value={query} onChange={event=>setQuery(event.target.value)}/></label>
        {error ? <p role="alert">{error} <button type="button" onClick={retry}>Retry</button></p> : !state ? <p role="status">Loading conversations…</p> : <>
            {state.failures > 0 && <p role="alert">Some rooms could not be loaded. <button type="button" onClick={retry}>Retry</button></p>}
            <h2>Recent conversations</h2>
            <div className={styles.rows}>{rows.map(({key,room,group,lastMessage,url}) => <Link className={styles.row} to={url} key={key}>
                <RoomPicture avatar={room.avatar} preset={room.preset} className={styles.avatar}/>
                <span className={styles.copy}><strong>{room.roomName}</strong>{!group.isGeneral && <small>{group.name}</small>}<small>{lastMessage ? (lastMessage.senderId === user?.id ? 'You' : lastMessage.senderName)+': '+lastMessage.text : 'No messages yet'}</small></span>
                {lastMessage && <time dateTime={lastMessage.createdAt}>{new Date(lastMessage.createdAt).toLocaleDateString(undefined,{month:'short',day:'numeric'})}</time>}
            </Link>)}</div>
            {!rows.length && <p>{query.trim() ? 'No conversations match your search.' : 'No conversations yet. Join or create a room to start chatting.'}</p>}
        </>}
    </section>;
}
