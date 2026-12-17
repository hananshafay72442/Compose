import test from 'node:test';
import assert from 'node:assert/strict';
import { deadlineDate, deadlineDay, deadlineState } from '../src/features/deadlines/deadlinePresentation.js';

test('only events switch to past at the scheduled instant', () => {
    const zone = 'Asia/Karachi';
    const timing = deadlineDate('2026-12-17T09:00:00Z', zone);
    const now = timing.timestamp;
    const today = deadlineDay(now, zone);
    assert.equal(deadlineState(timing, today, now - 1, false, true), 'today');
    assert.equal(deadlineState(timing, today, now, false, true), 'past');
    assert.equal(deadlineState(timing, today, now, false), 'overdue');
    assert.equal(deadlineState(timing, today, now, true, true), 'completed');
});

test('all-day events follow their stored cutoff across display time zones', () => {
    const zone = 'America/Los_Angeles';
    const timing = deadlineDate('2026-12-17T18:59:59Z', zone, '2026-12-17');
    const today = deadlineDay(timing.timestamp, zone);
    assert.equal(deadlineState(timing, today, timing.timestamp - 1, false, true), 'today');
    assert.equal(deadlineState(timing, today, timing.timestamp, false, true), 'past');
    assert.equal(deadlineState(timing, today, timing.timestamp, false, false), 'overdue');
});
