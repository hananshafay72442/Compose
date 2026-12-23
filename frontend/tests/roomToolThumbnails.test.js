import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('all room tools use full-frame local vector previews', () => {
    const source = readFileSync(new URL('../src/features/rooms/RoomDetail.jsx', import.meta.url), 'utf8');
    assert.ok(source.includes('/room-tools/${id}.svg'));
    for (const id of ['pulse', 'visual-board', 'board', 'videos', 'gpa', 'tasks']) {
        const svg = readFileSync(new URL(`../public/room-tools/${id}.svg`, import.meta.url), 'utf8');
        assert.match(svg, /viewBox="43 24 384 216"/, id);
        assert.doesNotMatch(svg, /<pattern|url\(#dots\)/, id);
        assert.match(svg, /<\/svg>\s*$/, id);
        assert.ok((svg.match(/<(?:rect|circle|path|text)\b/g) || []).length >= 20, id);
        assert.ok(svg.length < 24000, id);
        assert.doesNotMatch(svg, /<script|<image|<foreignObject/i, id);
    }
});
