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
                                <h2 title={room.roomName}>{room.roomName}</h2>
                                <p>{room.description || roomType(room.preset).description}</p>
                                <div className={styles.meta}>
                                    <span><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="7" r="3" /><path d="M3 20v-3a6 6 0 0 1 12 0v3m2-16a3 3 0 0 1 0 6m2 10v-3a6 6 0 0 0-2-4" /></svg>{room.memberCount} {room.memberCount === 1 ? 'member' : 'members'}</span>
                                    <span className={styles.roomOpen}>Open room <svg className={styles.enterArrow} viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-5-5 5 5-5 5" /></svg></span>
                                </div>
                            </div>
                        </Link>
                    ))}
                </div>
            )}
            {rooms?.length > 0 && filtered.length === 0 && <div className={styles.noResults}><h2>No matching rooms</h2><p>Try a different name or room type.</p><button onClick={() => {setQuery(''); setType('all');}}>Clear filters</button></div>}
        </section>
    );
}
