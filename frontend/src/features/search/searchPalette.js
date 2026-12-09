import { routePaths } from '../../app/routePaths.js';

export const searchKinds = [
    ['all','Everything'], ['command','Pages and actions'], ['room','Rooms'],
    ['conversation','Conversations'], ['document','Documents'], ['resource','Resources'],
    ['folder','Folders'], ['file','Files'], ['message','Messages'], ['task','Tasks'],
    ['deadline','Deadlines'], ['announcement','Announcements'], ['video-note','Video notes'],
];

export const searchLabels = Object.fromEntries(searchKinds);

const entries = [
    ['Create a room',routePaths.newRoom,'add','new create project workspace'],
    ['Join a room',routePaths.joinRoom,'join','invite invitation code'],
    ['Open calendar',routePaths.calendar,'calendar','schedule dates events'],
    ['Open chats',routePaths.chats,'conversation','chat messages conversations inbox'],
    ['Open dashboard',routePaths.dashboard,'dashboard','home overview'],
    ['Open rooms',routePaths.rooms,'room','projects workspaces'],
    ['Open deadlines',routePaths.deadlines,'deadline','assignments due dates tasks'],
    ['Open university',routePaths.university,'university','courses moodle canvas moellim'],
    ['Open notifications',routePaths.notifications,'notification','alerts reminders'],
    ['Open settings',routePaths.settings,'settings','theme appearance dark mode color preferences'],
    ['Open profile',routePaths.profile,'profile','account avatar'],
    ['Open support',routePaths.support,'support','help feedback'],
];

const normalize = value => value.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase();

export function commandResults(query, kind = 'all') {
    if (kind !== 'all' && kind !== 'command') return [];
    const term = normalize(query.trim());
    const words = term.split(/\s+/).filter(Boolean);
    return entries.map(([title,url,icon,keywords],index) => {
        const label = normalize(title);
        const searchable = normalize(title + ' ' + keywords);
        if (!words.every(word => searchable.includes(word))) return null;
        const rank = label === term ? 0 : label.startsWith(term) ? 1 : label.includes(term) ? 2 : 3;
        return { kind:'command', id:index, title, url, icon, rank };
    }).filter(Boolean).sort((a,b)=>a.rank-b.rank || a.id-b.id)
      .slice(0, term || kind === 'command' ? entries.length : 6);
}

export function contentResults(rows, kind = 'all') {
    if (kind === 'command' || !Array.isArray(rows)) return [];
    const seen = new Set();
    return rows.filter(row => {
        if (!row || row.kind === 'command' || row.kind === 'all' || !Object.hasOwn(searchLabels,row.kind)
            || (kind !== 'all' && row.kind !== kind)
            || typeof row.title !== 'string' || typeof row.url !== 'string'
            || !/^\/dashboard\/rooms\/[0-9]{6}(?:\?|$)/.test(row.url)) return false;
        const key = resultKey(row);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
}

export function resultKey(row) {
    return row.kind + ':' + row.id + ':' + row.url;
}

export function queryKey(query, kind) {
    const term = query.trim();
    return kind !== 'command' && term.length >= 2 ? JSON.stringify([term,kind]) : '';
}

export function stepSelection(current, length, direction) {
    if (!length) return -1;
    if (current < 0 || current >= length) return direction > 0 ? 0 : length - 1;
    return (current + direction + length) % length;
}

export function isPaletteShortcut(event) {
    return !event.defaultPrevented && !event.repeat && !event.isComposing
        && !event.altKey && !event.shiftKey && Boolean(event.ctrlKey || event.metaKey)
        && event.key?.toLowerCase() === 'k';
}
