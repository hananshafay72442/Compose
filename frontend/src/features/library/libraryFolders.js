export function folderTrail(id, folders) {
    const index = new Map(folders.map(folder => [folder.id, folder]));
    const trail = [], seen = new Set();
    while (id && index.has(id) && !seen.has(id)) {
        seen.add(id);
        const folder = index.get(id);
        trail.unshift(folder);
        id = folder.parentId;
    }
    return trail;
}

export function folderLocation(id, folders) {
    return ['Library', ...folderTrail(id, folders).map(folder => folder.name)].join(' / ');
}

export function folderOptions(folders) {
    return folders.map(folder => ({ ...folder, path: folderTrail(folder.id, folders).map(item => item.name).join(' / ') }))
        .sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true, sensitivity: 'base' }));
}
