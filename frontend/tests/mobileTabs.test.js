import test from 'node:test';
import assert from 'node:assert/strict';
import { mobileTabs, mobileSwipeTarget } from '../src/layouts/dashboard/mobileTabs.js';

const swipe = (dx, extra = {}) => ({ dx, dy: 4, duration: 280, width: 390, ...extra });

test('swipes follow the visible tabs in both directions without wrapping', () => {
    mobileTabs.forEach(({ to }, i) => {
        assert.equal(mobileSwipeTarget(to, swipe(-120)), mobileTabs[i + 1]?.to || null);
        assert.equal(mobileSwipeTarget(to, swipe(120)), mobileTabs[i - 1]?.to || null);
    });
});

test('vertical scrolls, diagonals, taps and long presses do not change tabs', () => {
    for (const gesture of [swipe(-15), swipe(-110, { dy: 150 }), swipe(-90, { dy: 80 }),
        swipe(-120, { duration: 1100 }), swipe(-120, { duration: 0 })]) {
        assert.equal(mobileSwipeTarget('/dashboard', gesture), null);
    }
    assert.equal(mobileSwipeTarget('/dashboard', swipe(-50, { duration: 400 })), null);
    assert.equal(mobileSwipeTarget('/dashboard', swipe(-50, { duration: 90 })), '/dashboard/rooms');
});

test('room workspaces, forms, notification pages and settings are outside the tab sequence', () => {
    for (const path of ['/dashboard/rooms/new', '/dashboard/rooms/join', '/dashboard/rooms/example',
        '/dashboard/notifications', '/dashboard/settings', '/dashboard/support']) {
        assert.equal(mobileSwipeTarget(path, swipe(-140)), null);
    }
});
