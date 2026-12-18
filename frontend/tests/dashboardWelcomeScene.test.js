import assert from 'node:assert/strict';
import test from 'node:test';
import { welcomeScene } from '../src/pages/dashboard/welcomeScene.js';

test('the welcome scene switches at the time boundaries in the selected zone', () => {
    const zone = 'Asia/Karachi';
    for (const [instant, period] of [
        ['2026-12-17T23:59:00Z', 'night'],
        ['2026-12-18T00:00:00Z', 'morning'],
        ['2026-12-18T06:59:00Z', 'morning'],
        ['2026-12-18T07:00:00Z', 'afternoon'],
        ['2026-12-18T11:59:00Z', 'afternoon'],
        ['2026-12-18T12:00:00Z', 'evening'],
        ['2026-12-18T15:59:00Z', 'evening'],
        ['2026-12-18T16:00:00Z', 'night'],
    ]) {
        assert.equal(welcomeScene(Date.parse(instant), zone).period, period);
    }

    const instant = Date.parse('2026-12-18T13:00:00Z');
    assert.equal(welcomeScene(instant, zone).period, 'evening');
    assert.equal(welcomeScene(instant, 'America/New_York').period, 'morning');
});

test('the alternate illustration flips on the local date across month and year boundaries', () => {
    const variant = (instant) => welcomeScene(Date.parse(instant), 'Asia/Kolkata').alternate;

    assert.equal(variant('2026-12-31T15:00:00Z'), variant('2026-12-31T18:29:00Z'));
    assert.notEqual(variant('2026-12-31T18:29:00Z'), variant('2026-12-31T18:30:00Z'));
    assert.notEqual(variant('2027-01-31T18:29:00Z'), variant('2027-01-31T18:30:00Z'));
});
