export function chatRows(room, groups) {
    return groups.map(group => ({ key: room.token + ':' + group.id, room, group,
        lastMessage: group.lastMessage || null,
        url: '/dashboard/rooms/' + encodeURIComponent(room.token) + '?view=chat&group=' + encodeURIComponent(group.id) + '&from=chats' }));
}
export function filterChats(rows, query) {
    const needle = query.trim().toLocaleLowerCase();
    return rows.filter(({room,group,lastMessage}) => [room.roomName,group.name,lastMessage?.text,lastMessage?.senderName]
        .filter(Boolean).join(' ').toLocaleLowerCase().includes(needle))
        .sort((a,b) => (b.lastMessage?.id || 0) - (a.lastMessage?.id || 0) || a.room.roomName.localeCompare(b.room.roomName));
}
