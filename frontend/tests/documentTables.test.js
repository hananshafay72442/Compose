import test from 'node:test';
import assert from 'node:assert/strict';
import {parseTable,serializeTable} from '../src/features/collaboration/documentTables.js';
test('structured table cells round-trip without losing line breaks, pipes or backslashes',()=>{
  const rows=[['Heading','Other'],['A | B','C\\D\nE']];
  assert.deepEqual(parseTable(serializeTable(rows)),rows);
});
test('legacy table rows support real and escaped newlines and escaped delimiters',()=>{
  assert.deepEqual(parseTable('A | B\nC | D'),[['A','B'],['C','D']]);
  assert.deepEqual(parseTable('A | B\\nC | D'),[['A','B'],['C','D']]);
  assert.deepEqual(parseTable('A\\|B | C\\\\D'),[['A|B','C\\D']]);
});
test('empty structured tables fall back to a usable row',()=>{
  assert.ok(parseTable(serializeTable([])).length>0);
});
