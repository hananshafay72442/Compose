export function filterRoomDirectory(rooms,{query='',type='all',ownership='all'}={}) {
    const needle=query.trim().toLocaleLowerCase();
    return rooms.filter(room=>(type==='all' || room.preset===type)
        && (ownership==='all' || (ownership==='owned' ? room.isOwner : !room.isOwner))
        && (room.roomName+' '+(room.description || '')).toLocaleLowerCase().includes(needle));
}
