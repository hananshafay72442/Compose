export function chatRows(room, groups) {
    return groups.map(group => ({
        key: room.token + ':' + group.id,
        room,
        group,
        lastMessage: group.lastMessage || null,
        url: '/dashboard/rooms/' + encodeURIComponent(room.token) + '?view=chat&group=' + encodeURIComponent(group.id) + '&from=chats',
    }));
}

function matchingChats(rows, query) {
    const needle = query.trim().toLocaleLowerCase();
    return rows.filter(({ room, group, lastMessage }) => [room.roomName, group.name, lastMessage?.text, lastMessage?.senderName]
        .filter(Boolean).join(' ').toLocaleLowerCase().includes(needle));
}

export function filterChats(rows, query) {
    return matchingChats(rows, query)
        .sort((a, b) => (b.lastMessage?.id || 0) - (a.lastMessage?.id || 0) || a.room.roomName.localeCompare(b.room.roomName));
}

export function recentChats(rows, query) {
    return matchingChats(rows, query).sort((a, b) =>
        (Date.parse(b.lastMessage?.createdAt) || 0) - (Date.parse(a.lastMessage?.createdAt) || 0)
        || (b.lastMessage?.id || 0) - (a.lastMessage?.id || 0)
        || a.room.roomName.localeCompare(b.room.roomName)
        || a.room.token.localeCompare(b.room.token)
        || a.group.name.localeCompare(b.group.name));
}
