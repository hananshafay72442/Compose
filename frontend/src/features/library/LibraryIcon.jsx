const paths = {
    down: <path d="m6 9 6 6 6-6" />,
    check: <path d="m5 12 4 4L19 6" />,
    filter: <><path d="M3 6h18M6 12h12m-9 6h6" /></>,
    grid: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>,
    largeGrid: <rect x="4" y="4" width="16" height="16" rx="2" />,
    list: <><path d="M9 5h12M9 12h12M9 19h12" /><path d="M3 5h1m-1 7h1m-1 7h1" /></>,
    upload: <><path d="M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5" /></>,
    select: <><rect x="4" y="4" width="16" height="16" rx="3" /><path d="m8 12 3 3 5-6" /></>,
    rename: <><path d="m15 4 5 5M4 20l5-1L21 7l-5-5L4 14v6Z" /></>,
    announcement: <><path d="m4 9 13-5v16L4 15V9Zm0 0H2v6h2m3 1 2 5h3l-2-4M21 8v8" /></>,
    video: <><rect x="2" y="5" width="20" height="14" rx="3" /><path d="m10 9 5 3-5 3Z" fill="currentColor" /></>,
    deadline: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4m10-4v4M3 10h18m-13 5 3 3 5-5" /></>,
    more: <><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></>,
    copy: <><rect x="8" y="8" width="13" height="13" rx="2" /><path d="M16 8V3H3v13h5" /></>,
    move: <><path d="M3 5h8l2 3h8v12H3V5Zm5 9h8m-3-3 3 3-3 3" /></>,
    trash: <><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7" /></>,
    share: <><path d="m14 4 7 7-7 7v-4C7 14 4 17 3 20c0-10 4-13 11-13V4Z" /></>,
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
    code: <path d="m8 7-5 5 5 5m8-10 5 5-5 5M14 5l-4 14" />,
    external: <><path d="M14 3h7v7m0-7L10 14M10 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5" /></>,
};

export default function LibraryIcon({ name, size = 18, className }) {
    return <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name] || paths.file}</svg>;
}

export function FolderPicture() {
    return <svg width="44" height="38" viewBox="0 0 48 40" fill="none" aria-hidden="true">
        <path d="M3 9a4 4 0 0 1 4-4h10l5 5h19a4 4 0 0 1 4 4v17a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9Z" fill="#E7AD32" fillOpacity=".24" stroke="#B98114" strokeWidth="1.5" />
        <path d="M3 16a4 4 0 0 1 4-4h34a4 4 0 0 1 4 4v15a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V16Z" fill="var(--folder-surface, var(--surface))" />
        <path d="M3 16a4 4 0 0 1 4-4h34a4 4 0 0 1 4 4v15a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V16Z" fill="#E7AD32" fillOpacity=".16" stroke="#B98114" strokeWidth="1.5" />
        <path d="M10 27h9" stroke="#B98114" strokeWidth="1.5" strokeLinecap="round" />
    </svg>;
}

const fileTypes = [
    { extensions: ['pdf'], color: '#C93636', label: 'PDF' },
    { extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'avif', 'bmp', 'heic', 'ico', 'tif', 'tiff'], color: '#7C4DB5', label: 'Image', symbol: 'image' },
    { extensions: ['doc', 'docx', 'odt', 'rtf'], color: '#2463B5', label: 'DOC' },
    { extensions: ['xls', 'xlsx', 'csv', 'ods'], color: '#238050', label: 'XLS', symbol: 'sheet' },
    { extensions: ['ppt', 'pptx', 'odp'], color: '#C05A29', label: 'PPT' },
    { extensions: ['zip', 'rar', '7z', 'gz', 'tar'], color: '#8A6C3C', label: 'ZIP', symbol: 'archive' },
    { extensions: ['mp4', 'mov', 'webm', 'avi', 'mkv'], color: '#B23B70', label: 'Video', symbol: 'video' },
    { extensions: ['mp3', 'wav', 'ogg', 'm4a', 'flac'], color: '#197E87', label: 'Audio', symbol: 'audio' },
    { extensions: ['js', 'jsx', 'ts', 'tsx', 'py', 'cpp', 'c', 'h', 'html', 'css', 'json', 'java', 'sql'], color: '#447082', label: 'Code', symbol: 'code' },
];

export function ResourcePicture({ resource }) {
    const extension = (resource.fileName || '').split('.').at(-1).toLowerCase();
    const type = resource.kind === 'link' ? { color: '#247D96', label: 'Link', symbol: 'link' }
        : resource.kind === 'note' ? { color: '#AC751C', label: 'Note', symbol: 'note' }
        : fileTypes.find(type => type.extensions.includes(extension)) || { color: '#637487', label: 'File' };
    const symbols = {
        image: <><circle cx="18" cy="21" r="2.5" fill="currentColor" stroke="none" /><path d="m12 34 8-9 5 5 4-4 6 8H12Z" fill="currentColor" stroke="none" /></>,
        sheet: <><rect x="12" y="20" width="23" height="16" rx="1" /><path d="M12 26h23m-23 5h23M20 20v16m7-16v16" /></>,
        archive: <><path d="M22 16v15m-3-12h6m-6 5h6m-6 5h6" /><rect x="20" y="31" width="5" height="6" rx="1" /></>,
        video: <path d="m19 20 13 9-13 8V20Z" fill="currentColor" stroke="none" />,
        audio: <><path d="M22 33V19l10-2v13M22 23l10-2" /><ellipse cx="18.5" cy="34" rx="3.5" ry="2.5" fill="currentColor" /><ellipse cx="28.5" cy="31" rx="3.5" ry="2.5" fill="currentColor" /></>,
        code: <path d="m18 23-6 6 6 6m12-12 6 6-6 6m-5-14-3 16" />,
        link: <><path d="m20 30 8-8m-9 4-3 3a5 5 0 0 0 7 7l3-3m-4-9 3-3a5 5 0 0 1 7 7l-3 3" /></>,
        note: <path d="M13 21h21M13 27h21M13 33h15" />,
    };
    return <svg width="44" height="50" viewBox="0 0 48 54" fill="none" aria-hidden="true" data-file-type={type.label} style={{ color: type.color }}>
        <path d="M9 2h21l10 10v37a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3Z" fill="var(--folder-surface, var(--surface))" stroke="currentColor" strokeWidth="1.4" />
        <path d="M9 2h21l10 10v37a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3Z" fill="currentColor" fillOpacity=".08" />
        <path d="M30 2v10h10" fill="currentColor" fillOpacity=".2" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
        {type.symbol ? <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{symbols[type.symbol]}</g> : <><rect x="3" y="24" width="36" height="17" rx="3" fill="currentColor" /><text x="21" y="35.5" textAnchor="middle" fill="white" fontFamily="Arial, sans-serif" fontWeight="700" fontSize="10">{type.label.toUpperCase()}</text></>}
    </svg>;
}
