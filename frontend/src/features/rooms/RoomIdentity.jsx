import AddIcon from '../../components/icons/AddIcon';
import styles from './avatars/RoomPicture.module.css';

const paths = {
    forward: 'm10 6 6 6-6 6',
    invite: 'M11 20H4v-2a4 4 0 0 1 4-4h3m2-7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm5 7v7m-3.5-3.5h7',
    link: 'M10 13a4 4 0 0 0 6 .5l4-4a4 4 0 0 0-5.7-5.7l-2.1 2.1m1.8 5.1a4 4 0 0 0-6-.5l-4 4a4 4 0 0 0 5.7 5.7l2.1-2.1',
    qr: 'M3 3h6v6H3zm12 0h6v6h-6zM3 15h6v6H3zM15 15h3v3h3v3m-6-3v3m6-6v.01',
    tools: 'M4 4h6v6H4zm10 0h6v6h-6zM4 14h6v6H4zm10 0h6v6h-6z',
    back: 'M20 12H4m6 6-6-6 6-6',
    room: 'M3 7h7l2 2h9v10H3z',
    chat: 'M6 18H4l1-4a8 8 0 1 1 3 3.6L4 20l1-4M9 10h7m-7 4h4',
    people: 'M15 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2m18 0v-2a4 4 0 0 0-3-4M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm4-4a4 4 0 0 1 0 8',
    refresh: 'M20 8V3l-2.1 2.3A8 8 0 1 0 20 14M20 8h-5',
    search: 'M17.5 10.25a7.25 7.25 0 1 1-14.5 0 7.25 7.25 0 0 1 14.5 0ZM15.38 15.38 21 21',
    join: 'M15 4h5v16h-5M3 12h12m-4-4 4 4-4 4',
    settings: 'M4 7h3m4 0h9M4 17h9m4 0h3M11 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm6 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
    grading: 'M8 5H5v16h14V5h-3M8 3h8v4H8zM8 11l1.5 1.5 2.5-3M14 11h2M8 16l1.5 1.5 2.5-3M14 16h2',
    documents: 'M5 3h10l4 4v14H5zm10 0v5h4M8 12h8m-8 4h8',
    pulse: 'M3 12h4l3-7 4 14 3-7h4',
    library: 'M4 4h6v16H4zm6 0h5v16h-5zm7 1 4 1-3 14-4-1',
    announcement: 'M3 10v4h4l10 5V5L7 10H3zm4 4 2 6h3l-2-5m10-6 1-1m-1 5h2m-2 4 1 1',
    pin: 'm15 4 5 5-3 1-2 4v3l-3 1-6-6 1-3h3l4-2ZM9 15l-5 5',
    board: 'M5 5h14v10H5zm7 10v5m-3 0h6',
    video: 'M4 6h16v12H4zm6 3 5 3-5 3Z',
    meeting: 'M3 8a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Zm13 2 4.3-2.7a.5.5 0 0 1 .7.4v8.6a.5.5 0 0 1-.7.4L16 14',
    hangup: 'M21 14.5v-2.3c0-.6-.3-1.2-.8-1.6a14 14 0 0 0-16.4 0c-.5.4-.8 1-.8 1.6v2.3a1 1 0 0 0 1 1h3.1a1 1 0 0 0 1-1v-2a11.6 11.6 0 0 1 7.8 0v2a1 1 0 0 0 1 1H20a1 1 0 0 0 1-1Z',
    down: 'm6 9 6 6 6-6',
    calendar: 'M4 6h16v14H4zM4 10h16M8 4v4m8-4v4',
    deadlines: 'M9 5H5v15h14V5h-4m-6 0a3 3 0 0 1 6 0v2H9Zm0 8 2 2 4-4',
    tasks: 'M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2',
};
export function RoomIcon({ name, size = 20 }) {
    if (name === 'add') return <AddIcon size={size} />;
    return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}
export function RoomMark({ name, id = 0, icon, className = '' }) {
    const initials = name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('').toLocaleUpperCase();
    return <span className={`${styles.picture} ${className}`} data-tone={id % 4} aria-hidden="true">
        {icon ? <RoomIcon name={icon} /> : initials}
    </span>;
}
export function MemberCount({ count }) {
    return <>{count} {count === 1 ? 'member' : 'members'}</>;
}
