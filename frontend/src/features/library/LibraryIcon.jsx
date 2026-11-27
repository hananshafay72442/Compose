const paths = {
    folder: <><path d="M3 7V5a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" /><path d="M3 8h18" /></>,
    folderAdd: <><path d="M3 7V5a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" /><path d="M9 13h6m-3-3v6" /></>,
    resourceAdd: <><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6Z" /><path d="M14 3v6h6m-11 6h6m-3-3v6" /></>,
    file: <><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6Z" /><path d="M14 3v6h6m-12 5h8m-8 4h5" /></>,
    note: <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8h8m-8 4h8m-8 4h5" /></>,
    link: <><path d="m10 13 4-4m-6 6-1 1a4 4 0 0 1-6-6l4-4a4 4 0 0 1 6 0m2 3 1-1a4 4 0 0 1 6 6l-4 4a4 4 0 0 1-6 0" transform="translate(1 1)" /></>,
    search: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4 4" /></>,
    chevron: <path d="m9 5 7 7-7 7" />,
    up: <path d="M12 20V4m-6 6 6-6 6 6" />,
    bookmark: <path d="M6 3h12v18l-6-4-6 4V3Z" />,
    pin: <><path d="m8 3 8 0-1 6 3 3v2H6v-2l3-3-1-6Zm4 11v7" /></>,
    close: <path d="m6 6 12 12M6 18 18 6" />,
    download: <><path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4" /></>,
    external: <><path d="M14 3h7v7m0-7L10 14M10 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5" /></>,
};

export default function LibraryIcon({ name, size = 18, className }) {
    return <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name] || paths.file}</svg>;
}

export function FolderPicture() {
    return <svg width="45" height="38" viewBox="0 0 48 40" fill="none" aria-hidden="true">
        <path d="M3 9a4 4 0 0 1 4-4h10l5 5h19a4 4 0 0 1 4 4v17a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9Z" fill="currentColor" fillOpacity=".15" stroke="currentColor" strokeWidth="1.5" />
        <path d="M3 16a4 4 0 0 1 4-4h34a4 4 0 0 1 4 4v15a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V16Z" fill="var(--folder-surface, var(--surface))" />
        <path d="M3 16a4 4 0 0 1 4-4h34a4 4 0 0 1 4 4v15a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V16Z" fill="currentColor" fillOpacity=".07" stroke="currentColor" strokeWidth="1.5" />
        <path d="M10 27h9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>;
}
