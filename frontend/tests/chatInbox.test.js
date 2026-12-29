import test from 'node:test';
import assert from 'node:assert/strict';
import {chatRows,filterChats,recentChats,chatTimeLabel} from '../src/pages/chats/chatInbox.js';
const a={token:'room A',roomName:'Engineering'},b={token:'room B',roomName:'Project'};
test('chat links preserve room/group identity and use existing room chat route',()=>{
    const [row]=chatRows(a,[{id:2,name:'General',lastMessage:null}]);
    assert.equal(row.url,'/dashboard/rooms/room%20A?view=chat&group=2&from=chats');
    assert.equal(row.key,'room A:2');
});
test('inbox sorts actual message previews, supports search and empty conversations',()=>{
    const rows=[...chatRows(a,[{id:1,name:'General',lastMessage:{id:1,text:'notes',senderName:'Ayesha'}},{id:2,name:'Empty'}]),...chatRows(b,[{id:3,name:'Planning',lastMessage:{id:9,text:'Meeting',senderName:'Hamza'}}])];
    assert.deepEqual(filterChats(rows,'').map(row=>row.group.id),[3,1,2]);
    assert.equal(filterChats(rows,'  NOTES ')[0].group.id,1);
    assert.equal(filterChats(rows,'hamza')[0].group.id,3);
    assert.equal(filterChats(rows,'missing').length,0);
});

test('mobile inbox interleaves individual chats from different rooms by message time', () => {
    const sameName = { token: 'other', roomName: a.roomName };
    const lastMessage = (id, createdAt, text) => ({ id, createdAt, text });
    const rows = [
        ...chatRows(a, [
            { id: 1, name: 'General', lastMessage: lastMessage(90, '2026-12-08T09:00:00Z', 'Review from yesterday') },
            { id: 2, name: 'Planning', lastMessage: lastMessage(10, '2026-12-09T09:00:00Z', 'Plan review') },
            { id: 3, name: 'Empty' },
        ]),
        ...chatRows(b, [{ id: 4, name: 'General', lastMessage: lastMessage(40, '2026-12-08T12:00:00Z', 'Another review') }]),
        ...chatRows(sameName, [{ id: 5, name: 'General' }]),
    ];
    const ids = query => recentChats(rows, query).map(({ group }) => group.id);

    assert.deepEqual(ids(''), [2, 4, 1, 5, 3]);
    assert.deepEqual(ids('review'), [2, 4, 1]);
    assert.deepEqual(ids('yesterday'), [1]);
    assert.deepEqual(recentChats(rows, 'no match'), []);
});

test('mobile chat filters keep matching conversations in their original recency order', () => {
    const campus = { ...b, preset: 'university' };
    const rows = [
        ...chatRows(campus, [
            { id: 2, name: 'General', isGeneral: true, lastMessage: { id: 3, text: 'Notes' } },
            { id: 3, name: 'Lecture notes', lastMessage: { id: 1, text: 'Notes' } },
        ]),
        ...chatRows(a, [{ id: 4, name: 'Planning', lastMessage: { id: 2, text: 'Notes' } }]),
    ];
    const ids = filter => recentChats(rows, 'notes', filter).map(row => row.group.id);
    assert.deepEqual(ids('university'), [2, 3]);
    assert.deepEqual(ids('groups'), [4, 3]);
});

test('mobile chat timestamps use the selected time zone when the date changes', () => {
    const now = new Date('2026-12-08T19:10:00Z');
    const earlier = '2026-12-08T18:55:00Z';
    assert.equal(chatTimeLabel(earlier, 'Asia/Karachi', now), 'Yesterday');
    assert.equal(chatTimeLabel(earlier, 'UTC', now), new Date(earlier).toLocaleTimeString(undefined, {
        timeZone: 'UTC', hour: 'numeric', minute: '2-digit',
    }));
    assert.match(chatTimeLabel('2025-11-01T12:00:00Z', 'UTC', now), /2025/);
    assert.equal(chatTimeLabel('invalid', 'UTC', now), '');
});

test('room groups use numeric dates only for messages before yesterday in the account timezone', () => {
    const zone = 'Asia/Karachi';
    const now = new Date('2026-12-28T19:05:00Z');
    const format = new Intl.DateTimeFormat('en-GB', { timeZone: zone });
    assert.equal(chatTimeLabel('2026-12-28T19:01:00Z', zone, now, format), chatTimeLabel('2026-12-28T19:01:00Z', zone, now));
    assert.equal(chatTimeLabel('2026-12-28T18:59:00Z', zone, now, format), 'Yesterday');
    assert.equal(chatTimeLabel('2026-12-26T20:00:00Z', zone, now, format), '27/12/2026');
});
