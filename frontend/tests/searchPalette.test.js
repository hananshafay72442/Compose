import test from 'node:test';
import assert from 'node:assert/strict';
import { commandResults,contentResults,queryKey,stepSelection,isPaletteShortcut } from '../src/features/search/searchPalette.js';

test('commands are useful without a query and match aliases and multiple terms',()=>{
    assert.equal(commandResults('')[0].title,'Create a room');
    assert.equal(commandResults('dark mode')[0].url,'/dashboard/settings');
    assert.equal(commandResults('join code')[0].url,'/dashboard/rooms/join');
    assert.equal(commandResults('moodle')[0].url,'/dashboard/university');
    assert.deepEqual(commandResults('chat','document'),[]);
    assert.deepEqual(commandResults('nothing matches'),[]);
});

test('search waits for two characters and does not query the server for commands',()=>{
    assert.equal(queryKey(' a ','all'),'');
    assert.equal(queryKey('hello','command'),'');
    assert.deepEqual(JSON.parse(queryKey('  plan  ','document')),['plan','document']);
    assert.notEqual(queryKey('plan','all'),queryKey('plan','document'));
});

test('only safe room destinations are accepted; duplicated rows are removed',()=>{
    const good={kind:'message',id:1,title:'hello',url:'/dashboard/rooms/123456?view=chat&group=2&message=1'};
    const file={kind:'file',id:1,title:'file',url:good.url};
    const bad=[{...good,url:'https://example.com'},{...good,url:'//example.com'},{...good,url:'/dashboard/admin'},{...good,kind:'command'},null];
    assert.deepEqual(contentResults([good,good,file,...bad]),[good,file]);
    assert.deepEqual(contentResults([good,file],'file'),[file]);
    assert.deepEqual(contentResults([good],'command'),[]);
});

test('keyboard navigation wraps both ways and handles empty results',()=>{
    assert.equal(stepSelection(2,3,1),0);
    assert.equal(stepSelection(0,3,-1),2);
    assert.equal(stepSelection(0,0,1),-1);
    assert.equal(stepSelection(-1,4,-1),3);
    assert.equal(stepSelection(9,4,1),0);
});

test('Ctrl+K and Cmd+K work without hijacking other shortcuts',()=>{
    assert.equal(isPaletteShortcut({key:'k',ctrlKey:true}),true);
    assert.equal(isPaletteShortcut({key:'K',metaKey:true}),true);
    for(const extra of [{shiftKey:true},{altKey:true},{repeat:true},{isComposing:true},{defaultPrevented:true},{key:'f'},{ctrlKey:false}])
        assert.equal(isPaletteShortcut({key:'k',ctrlKey:true,...extra}),false);
});
