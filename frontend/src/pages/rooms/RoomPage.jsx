import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { listRooms } from '../../features/rooms/roomApi';
import Skeleton from '../../components/Skeleton';
import RoomDataError from '../../features/rooms/RoomDataError';
import RoomPicture from '../../features/rooms/avatars/RoomPicture';
import { roomType, roomTypes } from '../../features/rooms/avatars/roomPictures';
import RoomIllustration from '../../components/RoomIllustration';
import styles from './RoomPage.module.css';
import RoomGlyph from '../../features/rooms/avatars/RoomGlyph';
import RoomsHeaderArt from './RoomsHeaderArt';

function RoomCardSketch({ type }) {
    return <svg className={styles.cardSketch} viewBox="0 0 72 56" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {type === 'study' ? <><path d="M15 12h25l8 8v28H15V12Z" /><path d="M40 12v8h8M21 26h20m-20 7h15" /><g><path d="M23 6h25l8 8v26" /><path d="m43 34 4 4 9-10" /></g></>
        : type === 'community' ? <><circle cx="36" cy="27" r="8" /><path d="m29 24-12-7m26 7 12-7M36 35v10" /><g><circle cx="13" cy="14" r="5" /><circle cx="59" cy="14" r="5" /><circle cx="36" cy="49" r="4" /></g></>
        : type === 'university' ? <><path d="m9 19 27-12 27 12-27 12L9 19Z" /><g><path d="M19 25v14c11 7 23 7 34 0V25M63 19v21" /><circle cx="63" cy="44" r="2" /></g></>
        : type === 'project' || type === 'work' ? <><rect x="12" y="9" width="48" height="37" rx="4" /><path d="M12 19h48M36 19v27" /><g><rect x="19" y="25" width="10" height="6" rx="1.5" /><rect x="43" y="25" width="10" height="12" rx="1.5" /><path d="M19 36h10" /></g></>
        : <><path d="M13 10h31a4 4 0 0 1 4 4v18a4 4 0 0 1-4 4H25l-10 8v-8h-2a4 4 0 0 1-4-4V14a4 4 0 0 1 4-4Z" /><g><path d="M53 21h6a4 4 0 0 1 4 4v17a4 4 0 0 1-4 4h-2v6l-8-6H36" /><path d="M19 20h19m-19 7h12" /></g></>}
    </svg>;
}

function setRoomRippleOrigin(event) {
    if (event.pointerType === 'touch' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const card = event.currentTarget;
    const { left, top, width, height } = card.getBoundingClientRect();
    const x = Math.min(width, Math.max(0, event.clientX - left));
    const y = Math.min(height, Math.max(0, event.clientY - top));
    const radius = Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
    card.style.setProperty('--room-ripple-x', `${x}px`);
    card.style.setProperty('--room-ripple-y', `${y}px`);
    card.style.setProperty('--room-ripple-size', `${Math.ceil(radius * 2)}px`);
}

export default function RoomPage() {
    const [rooms, setRooms] = useState(null);
    const [error, setError] = useState(null);
    const [query, setQuery] = useState('');
    const [type, setType] = useState('all');
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
        const controller = new AbortController();
        listRooms({ signal: controller.signal }).then(setRooms).catch(err => {
            if (!controller.signal.aborted) setError(err);
        });
        return () => controller.abort();
    }, [attempt]);

    const filtered = rooms?.filter(room => (type === 'all' || room.preset === type) && `${room.roomName} ${room.description || ''}`.toLowerCase().includes(query.trim().toLowerCase()));

    return (
        <section className={styles.page}>
            <header className={styles.heading}>
                <div>
                    <h1>Your rooms</h1>
                    <p>Your conversations, classes and projects. Each with its own space.</p>
                </div>
                <RoomsHeaderArt />
                <div className={styles.actions}>
                    <Link to="/dashboard/rooms/new" className={styles.newButton}>
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                            <rect x="3" y="3" width="18" height="18" rx="4" />
                            <path d="M12 7v10M7 12h10" />
                        </svg>
                        New
                    </Link>
                    <Link to="/dashboard/rooms/join" className={styles.joinButton}>
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M14 4h6v16h-6M3 12h12m-5-5 5 5-5 5" />
                        </svg>
                        Join
                    </Link>
                </div>
            </header>

            {rooms && rooms.length > 0 && <div className={styles.toolbar}>
                <label data-search-field className={styles.search}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6" /><path d="m15 15 5 5" /></svg><input type="search" placeholder="Find a room…" aria-label="Find a room" value={query} onChange={event => setQuery(event.target.value)} /></label>
                <div className={styles.filters} role="group" aria-label="Room type"><button aria-pressed={type === 'all'} onClick={() => setType('all')}>All rooms <span>{rooms.length}</span></button>{roomTypes.filter(item => rooms.some(room => room.preset === item.value)).map(item => <button key={item.value} aria-pressed={type === item.value} onClick={() => setType(item.value)}><RoomGlyph type={item.value} />{item.label}</button>)}</div>
            </div>}
            {error ? <RoomDataError error={error} retry={() => { setError(null); setAttempt(value => value + 1); }} />
            : !rooms ? <Skeleton /> : rooms.length === 0 ? (
                <div className={styles.emptyState}>
                    <RoomIllustration className={styles.emptyStateArt} />
                    <h2>Your next idea needs a room</h2>
                    <p>Create a room or join your team using the buttons above.</p>
                </div>
            ) : (
                <div className={styles.grid} aria-label="Your rooms">
                    {filtered.map(room => (
                        <Link key={room.token} to={'/dashboard/rooms/' + room.token} className={styles.card}
                            onPointerEnter={setRoomRippleOrigin}>
                            <div className={styles.cardSurface}>
                                <div className={styles.cardHeader}>
                                    <RoomPicture avatar={room.avatar} preset={room.preset} className={styles.icon} />
                                    <span className={styles.badge}>{roomType(room.preset).label}</span>
                                    <span className={styles.roomRole}>{room.isOwner ? 'Owner' : 'Member'}</span>
                                </div>
                                <div className={styles.roomIdentity}>
                                    <h2 title={room.roomName}>{room.roomName}</h2>
                                    <RoomCardSketch type={room.preset} />
                                </div>
                                <p>{room.description || roomType(room.preset).description}</p>
                                <div className={styles.meta}>
                                    <span><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="7" r="3" /><path d="M3 20v-3a6 6 0 0 1 12 0v3m2-16a3 3 0 0 1 0 6m2 10v-3a6 6 0 0 0-2-4" /></svg>{room.memberCount} {room.memberCount === 1 ? 'member' : 'members'}</span>
                                    <span className={styles.roomOpen}>Open room <svg className={styles.enterArrow} viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-5-5 5 5-5 5" /></svg></span>
                                </div>
                            </div>
                        </Link>
                    ))}
                    {filtered.length === 0 && <div className={styles.noResults}><h2>No matching rooms</h2><p>Try a different name or room type.</p><button onClick={() => {setQuery(''); setType('all');}}>Clear filters</button></div>}
                </div>
            )}
        </section>
    );
}
