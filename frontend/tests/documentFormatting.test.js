import test from 'node:test';
import assert from 'node:assert/strict';
import {canonicalBlock,splitLines,markActive} from '../src/features/collaboration/documentFormatting.js';
test('formatting remains scoped to selected text and line breaks',()=>{
 const block={id:'a',kind:'list',text:'first\nsecond',runs:[{text:'first\n',bold:true},{text:'second',italic:true}],align:'right'};
 assert.deepEqual(splitLines(block),[[{text:'first',bold:true}],[{text:'second',italic:true}]]);
 assert.equal(markActive(block.runs,0,5,'bold'),true);assert.equal(markActive(block.runs,0,8,'bold'),false);
 assert.equal(canonicalBlock(block).align,'right');assert.deepEqual(canonicalBlock({id:'a',kind:'paragraph',text:'legacy'}),{id:'a',kind:'paragraph',text:'legacy'});
});
