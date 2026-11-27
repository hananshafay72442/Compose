import test from 'node:test';
import assert from 'node:assert/strict';
import { folderTrail, folderLocation, folderOptions } from '../src/features/library/libraryFolders.js';

const folders = [
    { id: 1, name: 'Coursework', parentId: null },
    { id: 2, name: 'Data structures', parentId: 1 },
    { id: 3, name: 'Notes', parentId: 2 },
    { id: 4, name: 'Project', parentId: null },
    { id: 5, name: 'Notes', parentId: 4 },
];

test('breadcrumbs identify every ancestor without including sibling folders', () => {
    assert.deepEqual(folderTrail(3, folders).map(folder => folder.id), [1, 2, 3]);
    assert.equal(folderLocation(3, folders), 'Library / Coursework / Data structures / Notes');
    assert.equal(folderLocation(null, folders), 'Library');
});
test('folder destinations distinguish repeated names in different branches', () => {
    assert.deepEqual(folderOptions(folders).filter(folder => folder.name === 'Notes').map(folder => folder.path),
        ['Coursework / Data structures / Notes', 'Project / Notes']);
});
test('stale folder IDs and malformed ancestry never trap navigation in a loop', () => {
    assert.deepEqual(folderTrail(999, folders), []);
    assert.deepEqual(folderTrail(6, [{ id: 6, parentId: 7 }, { id: 7, parentId: 6 }]).map(folder => folder.id), [7, 6]);
});
