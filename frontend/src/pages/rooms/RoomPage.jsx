import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { listRooms } from '../../features/rooms/roomApi';
import Skeleton, { SkeletonBar } from '../../components/Skeleton';
import AddIcon from '../../components/icons/AddIcon';
import RoomDataError from '../../features/rooms/RoomDataError';
import ProfileAvatar from '../../features/account/avatars/ProfileAvatar';
import RoomPicture from '../../features/rooms/avatars/RoomPicture';
import { roomType, roomTypes } from '../../features/rooms/avatars/roomPictures';
import RoomIllustration from '../../components/RoomIllustration';
import styles from './RoomPage.module.css';
import RoomGlyph from '../../features/rooms/avatars/RoomGlyph';
import MobileRoomActions from '../../features/rooms/MobileRoomActions';
import directory from '../../layouts/dashboard/MobileDirectory.module.css';

const PRESENCE_REFRESH_MS = 30_000;

function ActiveRoomMembers({ presence }) {
    if (!presence?.members.length) return null;
    const { count, members } = presence;
    const extra = count - members.length;
    const names = members.map(member => member.name).join(', ');
    const label = `${count} active ${count === 1 ? 'member' : 'members'}: ${names}${extra > 0 ? ` and ${extra} more` : ''}`;
    return <span className={styles.activeMembers} role="img" aria-label={label}>
        {members.map(member => <ProfileAvatar key={member.id} avatar={member.avatar} name={member.name} className={styles.memberAvatar} />)}
        {extra > 0 && <span className={styles.extraMembers} aria-hidden="true">+{extra}</span>}
    </span>;
}

function MobileRoomList({ rooms }) {
    return <ul className={directory.list} role="list" aria-label="Your rooms">
        {rooms.map(room => <li key={room.token}>
            <Link to={'/dashboard/rooms/' + room.token} className={`${directory.row} ${styles.mobileRoom}`}>
                <RoomPicture avatar={room.avatar} preset={room.preset} className={`${directory.avatar} ${styles.roomAvatar}`} />
                <div className={styles.mobileRoomDetails}>
                    <div className={styles.mobileRoomHeading}>
                        <h2>{room.roomName}</h2>
                        {room.archived ? <small>Archived</small> : room.isOwner && <small>Owner</small>}
                    </div>
                    <div className={styles.mobileRoomSummary}>
                        <div className={styles.mobileRoomCopy}>
                            {room.description && <p className={styles.roomDescription}>{room.description}</p>}
                            <span className={styles.mobileRoomMeta}>{roomType(room.preset).label} , {room.memberCount} {room.memberCount === 1 ? 'member' : 'members'}</span>
                        </div>
                        {room.activeMembers?.members?.length > 0 && <div className={styles.mobilePresence}>
                            <span className={styles.presenceLabel} aria-hidden="true">Active now</span>
                            <ActiveRoomMembers presence={room.activeMembers} />
                        </div>}
                    </div>
                </div>
            </Link>
        </li>)}
    </ul>;
}

function RoomsLoading({ mobile }) {
    return <Skeleton label="Loading rooms">
        <div className={styles.toolbar}>
            <SkeletonBar className={styles.search} width={260} height={44} shape="control" />
            <div className={mobile ? directory.filters : styles.filters}>
                {[73, 86, 78].map(width => <SkeletonBar key={width} width={width} height={36} shape="pill" />)}
            </div>
        </div>
        {mobile ? <ul className={directory.list}>{[72, 56, 63, 68].map(width => <li key={width}>
            <div className={`${directory.row} ${styles.mobileRoom}`}>
                <SkeletonBar width={50} height={50} shape="round" />
                <div className={`${styles.mobileRoomDetails} compose-skeleton-lines`}>
                    <SkeletonBar width={width + '%'} height={16} />
                    <SkeletonBar width="83%" height={12} />
                    <SkeletonBar width="51%" height={11} />
                </div>
            </div>
        </li>)}</ul> : <div className={styles.grid}>{[72, 56, 63, 68, 49, 64].map(width => <div className={styles.card} key={width}>
            <div className={styles.cardSurface}>
                <div className={styles.cardHeader}>
                    <SkeletonBar width={30} height={30} /><SkeletonBar width={56} height={16} shape="pill" />
                    <SkeletonBar className={styles.roomRole} width={37} height={10} />
                </div>
                <div className={styles.roomIdentity}><SkeletonBar width={width + '%'} height={19} /></div>
                <div className="compose-skeleton-lines"><SkeletonBar width="90%" height={13} /><SkeletonBar width="66%" height={13} /></div>
                <div className={styles.meta}><SkeletonBar width={78} height={12} /><SkeletonBar width={67} height={12} /></div>
            </div>
        </div>)}</div>}
    </Skeleton>;
}

function setRoomRippleOrigin(event) {
    const card = event.currentTarget;
    const { left, top, width, height } = card.getBoundingClientRect();
    const x = Math.min(width, Math.max(0, event.clientX - left));
    const y = Math.min(height, Math.max(0, event.clientY - top));
    const radius = Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
    card.style.setProperty('--room-ripple-x', `${x}px`);
    card.style.setProperty('--room-ripple-y', `${y}px`);
    card.style.setProperty('--room-ripple-size', `${radius * 2}px`);
}

export default function RoomPage({ mobile = false }) {
    const [rooms, setRooms] = useState(null);
    const [error, setError] = useState(null);
    const [query, setQuery] = useState('');
    const [type, setType] = useState('all');
    const [ownership, setOwnership] = useState('all');
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
        const controller = new AbortController();
        let pending = false;
        async function refresh(initial = false) {
            if (pending || (!initial && document.hidden)) return;
            pending = true;
            try {
                const nextRooms = await listRooms({ signal: controller.signal });
                if (!controller.signal.aborted) {
                    setRooms(nextRooms);
                    setError(null);
                }
            } catch (err) {
                if (initial && !controller.signal.aborted) setError(err);
            } finally {
                pending = false;
            }
        }
        const refreshVisible = () => refresh();
        refresh(true);
        const timer = window.setInterval(refreshVisible, PRESENCE_REFRESH_MS);
        document.addEventListener('visibilitychange', refreshVisible);
        return () => {
            controller.abort();
            window.clearInterval(timer);
            document.removeEventListener('visibilitychange', refreshVisible);
        };
    }, [attempt]);

    const filtered = rooms?.filter(room => (type === 'all' || room.preset === type) && (mobile || ownership === 'all' || (ownership === 'owned' ? room.isOwner : !room.isOwner)) && `${room.roomName} ${room.description || ''}`.toLowerCase().includes(query.trim().toLowerCase()));

    return (
        <section className={styles.page} data-mobile={mobile || undefined}>
            <header className={styles.heading}>
                <div>
                    <h1>{mobile ? 'Rooms' : 'Your rooms'}</h1>
                    {!mobile && <p>Find your study groups and project spaces.</p>}
                </div>
                {mobile ? <MobileRoomActions /> : <div className={styles.actions}>
                    <Link to="/dashboard/rooms/new" className={styles.newButton}>
                        <AddIcon /> Create room
                    </Link>
                    <Link to="/dashboard/rooms/join" className={styles.joinButton}>
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M14 4h6v16h-6M3 12h12m-5-5 5 5-5 5" />
                        </svg>
                        Join room
                    </Link>
                </div>}
            </header>

            {rooms && rooms.length > 0 && <div className={styles.toolbar}>
                <label data-search-field className={styles.search}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6" /><path d="m15 15 5 5" /></svg><input type="search" placeholder="Find a room…" aria-label="Find a room" value={query} onChange={event => setQuery(event.target.value)} /></label>
                {!mobile && <div className={styles.ownership} role="group" aria-label="Room ownership">
                    {[['all','All rooms',rooms.length],['owned','Owned',rooms.filter(r=>r.isOwner).length],['joined','Joined',rooms.filter(r=>!r.isOwner).length]].map(([id,label,count])=><button type="button" key={id} aria-pressed={ownership===id} onClick={()=>setOwnership(id)}>{label} ({count})</button>)}
                    <select aria-label="Filter room type" value={type} onChange={event=>setType(event.target.value)}><option value="all">All types</option>{roomTypes.filter(item=>rooms.some(room=>room.preset===item.value)).map(item=><option key={item.value} value={item.value}>{item.label}</option>)}</select>
                </div>}
                {mobile && <div className={directory.filters} role="group" aria-label="Room type"><button aria-pressed={type === 'all'} onClick={() => setType('all')}>All rooms <span>{rooms.length}</span></button>{roomTypes.filter(item => rooms.some(room => room.preset === item.value)).map(item => <button key={item.value} aria-pressed={type === item.value} onClick={() => setType(item.value)}><RoomGlyph type={item.value} />{item.label}</button>)}</div>}
            </div>}
            {error ? <RoomDataError error={error} retry={() => { setError(null); setAttempt(value => value + 1); }} />
            : !rooms ? <RoomsLoading mobile={mobile} /> : rooms.length === 0 ? (
                <div className={styles.emptyState}>
                    <RoomIllustration className={styles.emptyStateArt} />
                    <h2>Your next idea needs a room</h2>
                    <p>Create a room or join your team using the buttons above.</p>
                </div>
            ) : (
                <div className={mobile ? styles.mobileResults : styles.grid} aria-label={mobile ? undefined : 'Your rooms'}>
                    {mobile ? Boolean(filtered.length) && <MobileRoomList rooms={filtered} /> : filtered.map(room => (
                        <Link key={room.token} to={'/dashboard/rooms/' + room.token} className={styles.card}
                            onPointerEnter={setRoomRippleOrigin} onPointerDown={setRoomRippleOrigin}>
                            <div className={styles.cardSurface}>
                                <div className={styles.cardHeader}>
                                    <RoomPicture avatar={room.avatar} preset={room.preset} className={styles.icon} />
                                    <span className={styles.badge}>{roomType(room.preset).label}</span>
                                    <span className={styles.roomRole}>{room.isOwner ? 'Owner' : 'Member'}</span>
                                </div>
                                <div className={styles.roomIdentity}>
                                    <h2 title={room.roomName}>{room.roomName}</h2>
                                </div>
                                <p>{room.description || roomType(room.preset).description}</p>
                                <div className={styles.meta}>
                                    <span className={styles.presenceSummary}>
                                        <ActiveRoomMembers presence={room.activeMembers} />
                                        <span className={styles.counts}><span>{room.memberCount} {room.memberCount === 1 ? 'member' : 'members'}</span>{room.activeMembers?.count > 0 && <span>{room.activeMembers.count} active now</span>}</span>
                                    </span>
                                    <span className={styles.roomOpen}>Open room <svg className={styles.enterArrow} viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-5-5 5 5-5 5" /></svg></span>
                                </div>
                            </div>
                        </Link>
                    ))}
                    {filtered.length === 0 && <div className={styles.noResults}><h2>No matching rooms</h2><p>Try a different name or room type.</p><button onClick={() => {setQuery(''); setType('all'); setOwnership('all');}}>Clear filters</button></div>}
                </div>
            )}
        </section>
    );
}
