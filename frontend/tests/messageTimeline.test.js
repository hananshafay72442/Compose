import assert from 'node:assert/strict';
import test from 'node:test';
import { dayLabel, followsMessage } from '../src/features/messaging/messageTimeline.js';

function message(time, senderId = 1) {
  return { senderId, createdAt: new Date(time).toISOString() };
}

test('group nearby messages from the same sender within a single local day', () => {
  const first = message('2026-12-24T23:50:00');
  assert.equal(followsMessage(first), false);
  assert.equal(followsMessage(message('2026-12-24T23:55:00'), first), true);
  assert.equal(followsMessage(message('2026-12-24T23:55:01'), first), false);
  assert.equal(followsMessage(message('2026-12-24T23:51:00', 2), first), false);
  assert.equal(followsMessage(message('2026-12-25T00:00:00'), message('2026-12-24T23:59:59')), false);
});

test('relative date labels follow the local calendar across months', () => {
  const now = new Date('2027-01-01T00:01:00');
  assert.equal(dayLabel(now, now), 'Today');
  assert.equal(dayLabel(new Date('2026-12-31T00:00:01'), now), 'Yesterday');
  assert.match(dayLabel(new Date('2026-12-30T23:59:59'), now), /2026/);
});
