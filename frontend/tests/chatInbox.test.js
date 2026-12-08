import test from 'node:test';
import assert from 'node:assert/strict';
import {chatRows,filterChats} from '../src/pages/chats/chatInbox.js';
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
