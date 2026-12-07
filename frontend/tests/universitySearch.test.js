import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { indexUniversities, searchUniversities } from '../src/pages/moellim/universitySearch.js';

const directory = JSON.parse(readFileSync(new URL('../../backend/app/moellim/universities.json', import.meta.url)));
const index = indexUniversities(directory);

test('university search handles campus abbreviations, accents, words and countries', () => {
    for (const [query, id] of [['NUCES', 'fast'], ['RIU', 'riphah'], ['KCL', 'kcl'], ['U of T', 'toronto'],
        ['  ecole   polytechnique ', 'epfl'], ['UC Davis', 'ucdavis'], ['Penn State', 'pennstate']]) {
        assert.ok(searchUniversities(index, query).some(item => item.id === id), query);
    }
    assert.ok(searchUniversities(index, 'university', 'PK').every(item => item.country === 'PK'));
    assert.deepEqual(searchUniversities(index, 'Riphah', 'US'), []);
    assert.deepEqual(searchUniversities(index, 'no-such-university-123'), []);
    assert.equal(searchUniversities(index, 'Stanford')[0].id, 'stanford');
});

test('suggestions prioritise available local routes and preserve unavailable status', () => {
    const suggestions = searchUniversities(index, '');
    assert.equal(suggestions[0].id, 'riphah');
    assert.equal(searchUniversities(index, 'NUST')[0].methods.length, 0);
    assert.equal(suggestions.length, directory.length);
    assert.equal(new Set(suggestions.map(item => item.id)).size, directory.length);
    assert.ok(searchUniversities(index, 'Pakistan').length > 0);
});

test('search indexing does not mutate the directory or require per-query requests', () => {
    const before = JSON.stringify(directory);
    for (const query of ['R', 'Ri', 'Rip', 'Riphah', 'Canvas', 'Moodle', 'Sakai']) searchUniversities(index, query);
    assert.equal(JSON.stringify(directory), before);
    assert.ok(directory.every(item => !Object.hasOwn(item, 'search')));
});

test('Pakistani campus searches select the correct NUML portal and new institutions', () => {
    assert.equal(searchUniversities(index, 'NUML').length, 3);
    for (const [query, id] of [['NUML Faculty Engineering', 'numl-fah-fec'], ['NUML FOL', 'numl-fms-fss-fol'],
        ['NUML Lahore', 'numl-regional'], ['IoBM', 'iobm'], ['IST Islamabad', 'ist']]) {
        assert.equal(searchUniversities(index, query)[0].id, id);
    }
});
