const paths = {
    general: 'M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-8l-6 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm2 5h10M7 13h6',
    university: 'm2 8 10-5 10 5-10 5L2 8Zm4 3v6c4 3 8 3 12 0v-6m4-3v9',
    project: 'M4 4h16v16H4ZM9 4v16m6-16v16M4 9h5m0 5h6m0-5h5',
    study: 'M12 6c-3-2-6-2-9-1v14c3-1 6-1 9 1m0-14c3-2 6-2 9-1v14c-3-1-6-1-9 1V6ZM6 9h3m6 0h3',
    community: 'M12 6v5m-6 5 6-5 6 5M9 3h6v4H9ZM3 16h6v5H3Zm12 0h6v5h-6Z',
    music: 'M4 10v4m4-8v12m4-15v18m4-15v12m4-8v4',
    code: 'm8 6-6 6 6 6m8-12 6 6-6 6m-3-14-2 16',
    coffee: 'M4 7h13v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V7Zm13 1h2a3 3 0 0 1 0 6h-2M7 3v1m4-1v1',
    compass: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm4 6-3 5-5 3 3-5 5-3Z',
};
export default function RoomGlyph({ type = 'general', ...props }) {
    return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}><path d={paths[type] || paths.general} stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
