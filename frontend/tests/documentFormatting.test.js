import test from 'node:test';
import assert from 'node:assert/strict';
import {canonicalBlock,splitLines,markActive,selectionValue,runStyle,validMark} from '../src/features/collaboration/documentFormatting.js';
test('formatting remains scoped to selected text and line breaks',()=>{
 const block={id:'a',kind:'list',text:'first\nsecond',runs:[{text:'first\n',bold:true},{text:'second',italic:true}],align:'right'};
 assert.deepEqual(splitLines(block),[[{text:'first',bold:true}],[{text:'second',italic:true}]]);
 assert.equal(markActive(block.runs,0,5,'bold'),true);assert.equal(markActive(block.runs,0,8,'bold'),false);
 assert.equal(canonicalBlock(block).align,'right');assert.deepEqual(canonicalBlock({id:'a',kind:'paragraph',text:'legacy'}),{id:'a',kind:'paragraph',text:'legacy'});
});

test('font size and color persist per selection and reject unsafe values',()=>{
 const block={id:'a',kind:'paragraph',text:'Red plain',runs:[{text:'Red',fontSize:24,color:'#d32f2f',bold:true},{text:' plain'}]};
 assert.deepEqual(canonicalBlock(block),block);
 assert.equal(selectionValue(block.runs,0,3,'fontSize'),24);
 assert.equal(selectionValue(block.runs,0,5,'color'),'mixed');
 assert.equal(selectionValue(block.runs,3,9,'color'),undefined);
 assert.equal(runStyle(block.runs[0]).fontSize,'24pt');assert.equal(runStyle(block.runs[0]).color,'#d32f2f');
 for(const [key,value] of [['fontSize',0],['fontSize',73],['fontSize','24'],['color','url(evil)'],['color','#XYZXYZ']])assert.equal(validMark(key,value),false);
});

test('highlight is independent of text color and limited to safe supported colors',()=>{
 const block={id:'h',kind:'paragraph',text:'Important text',runs:[{text:'Important',highlight:'#ffff00',color:'#2458c7',fontSize:18},{text:' text'}]};
 assert.deepEqual(canonicalBlock(block),block);
 assert.equal(selectionValue(block.runs,0,9,'highlight'),'#ffff00');
 assert.equal(selectionValue(block.runs,0,14,'highlight'),'mixed');
 assert.equal(runStyle(block.runs[0]).backgroundColor,'#ffff00');
 assert.equal(runStyle(block.runs[0]).color,'#2458c7');
 assert.equal(runStyle({text:'x',highlight:'#ffff00'}).color,'#20242e');
 assert.equal(validMark('highlight','url(evil)'),false);
});
