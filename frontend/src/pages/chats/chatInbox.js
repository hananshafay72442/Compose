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

export function recentChats(rows, query, filter = 'all') {
    return matchingChats(rows, query)
        .filter(({ room, group }) => filter === 'university' ? room.preset === 'university'
            : filter !== 'groups' || !group.isGeneral)
        .sort((a, b) =>
            (Date.parse(b.lastMessage?.createdAt) || 0) - (Date.parse(a.lastMessage?.createdAt) || 0)
            || (b.lastMessage?.id || 0) - (a.lastMessage?.id || 0)
            || a.room.roomName.localeCompare(b.room.roomName)
            || a.room.token.localeCompare(b.room.token)
            || a.group.name.localeCompare(b.group.name));
}

const dayFormatters = new Map();

function localDay(date, zone) {
    if (!dayFormatters.has(zone)) {
        dayFormatters.set(zone, new Intl.DateTimeFormat('en', { timeZone: zone, year: 'numeric', month: 'numeric', day: 'numeric' }));
    }
    const fields = Object.fromEntries(dayFormatters.get(zone).formatToParts(date).map(({ type, value }) => [type, value]));
    return Date.UTC(Number(fields.year), Number(fields.month) - 1, Number(fields.day));
}

export function chatTimeLabel(value, zone, now, dateFormat) {
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return '';
    const today = localDay(now, zone);
    const day = localDay(date, zone);
    if (day === today) return date.toLocaleTimeString(undefined, { timeZone: zone, hour: 'numeric', minute: '2-digit' });
    if (today - day === 86_400_000) return 'Yesterday';
    if (dateFormat) return dateFormat.format(date);
    return date.toLocaleDateString(undefined, {
        timeZone: zone, month: 'short', day: 'numeric',
        year: new Date(day).getUTCFullYear() !== new Date(today).getUTCFullYear() ? 'numeric' : undefined,
    });
}

// Keep the open conversation pinned even when newer messages reorder the inbox.
export function selectDesktopChat(rows,visible,chosen) {
    return chosen ? rows.find(row=>row.key===chosen) || null : visible[0] || null;
}
