import test from 'node:test';
import assert from 'node:assert/strict';
import {chatRows,filterChats,groupChats} from '../src/pages/chats/chatInbox.js';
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

test('mobile inbox orders room sections and their chats by latest message time', () => {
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
    const summarize = groups => groups.map(({ room, chats }) => [room.token, chats.map(chat => chat.group.id)]);

    assert.deepEqual(summarize(groupChats(rows, '')), [[a.token, [2, 1, 3]], [b.token, [4]], [sameName.token, [5]]]);
    assert.deepEqual(summarize(groupChats(rows, 'review')), [[a.token, [2, 1]], [b.token, [4]]]);
    assert.deepEqual(summarize(groupChats(rows, 'yesterday')), [[a.token, [1]]]);
    assert.deepEqual(groupChats(rows, 'no match'), []);
});
